"use server";

import { revalidatePath } from "next/cache";
import { isUuid, num, text } from "@/lib/form";
import { getUser } from "@/lib/supabase/server";
import { isValidTimeZone } from "@/lib/timezones";
import { WALL_CONTEXTS, type WallContext } from "@/lib/wall-stats";
import {
  buildTrades,
  looksLikeClosedTrades,
  looksLikeTradeList,
  looksLikeTradesyncer,
  parseClosedTrades,
  parseTradeList,
  parseTradesyncer,
  parseOrders,
  type Fill,
} from "@/lib/tradovate";

export type ImportState = {
  error?: string;
  result?: {
    fillsInFile: number;
    newFills: number;
    trades: number;
    accounts: string[];
    unknownAccounts: string[];
    openPositions: string[];
  };
};

const MAX_BYTES = 4 * 1024 * 1024 - 64 * 1024;

export async function importOrders(_prev: ImportState, fd: FormData): Promise<ImportState> {
  const { supabase, user } = await getUser();
  if (!user) return { error: "Sesión vencida. Volvé a ingresar." };

  // Archivo (CSV de Tradovate) o tabla pegada (Volumetrica).
  const file = fd.get("file");
  const pasted = String(fd.get("pasted") ?? "");
  const hasFile = file instanceof File && file.size > 0;
  if (!hasFile && pasted.trim() === "") {
    return { error: "Subí el CSV de Tradovate o pegá la lista de órdenes." };
  }
  if ((hasFile && file.size > MAX_BYTES) || pasted.length > MAX_BYTES) {
    return { error: "Es demasiado grande (máx. 4 MB). Importá un período más corto." };
  }
  const timeZone = String(fd.get("timezone") ?? "");
  if (!isValidTimeZone(timeZone)) {
    return { error: "Zona horaria inválida." };
  }

  const source = hasFile ? await file.text() : pasted;
  const chosenId = String(fd.get("account_id") ?? "");

  // Trades ya cerrados (tabla de Wall Street Funded, CSV de trades de Volumetrica o de Tradesyncer):
  // se guardan tal cual, sin rearmarlos desde órdenes.
  const tradeList = looksLikeTradeList(source);
  const tradesyncer = looksLikeTradesyncer(source);
  if (tradesyncer || tradeList || looksLikeClosedTrades(source)) {
    const closed = tradesyncer
      ? parseTradesyncer(source, timeZone)
      : tradeList
        ? parseTradeList(source)
        : parseClosedTrades(source, timeZone);
    if (closed.error) return { error: closed.error };
    const { data: accounts } = await supabase.from("accounts").select("id, account_number");
    const all = accounts ?? [];
    const byNumber = new Map(all.map((a) => [a.account_number.trim(), a]));
    const numberOf = (t: (typeof closed.trades)[number]) =>
      "account_number" in t ? String(t.account_number).trim() : "";
    const chosen = all.find((a) => a.id === chosenId);
    if (chosenId && !chosen) return { error: "Elegí una cuenta válida." };

    // Cuenta de cada trade: la del archivo; la elegida solo si el archivo no trae cuenta.
    const unknown = new Set<string>();
    const groups = new Map<string, { acc: (typeof all)[number]; rows: Record<string, unknown>[] }>();
    for (const t of closed.trades) {
      const n = numberOf(t);
      if (chosen && n && byNumber.has(n) && byNumber.get(n)!.id !== chosen.id) {
        return { error: `El archivo trae trades de ${n}, no de la cuenta elegida. Elegí "Automático".` };
      }
      const acc = chosen ?? (n ? byNumber.get(n) : undefined);
      if (!acc) {
        if (n) unknown.add(n);
        else return { error: "Esta tabla no dice de qué cuenta es: elegí la cuenta en el formulario." };
        continue;
      }
      const { account_number: _n, ...rest } = t as typeof t & { account_number?: string };
      void _n;
      const g = groups.get(acc.id) ?? { acc, rows: [] };
      g.rows.push({ ...rest, account_id: acc.id });
      groups.set(acc.id, g);
    }
    if (groups.size === 0) {
      return { error: `No tenés cuentas con estos números: ${[...unknown].join(", ")}. Crealas en Cuentas.` };
    }

    let newCount = 0;
    let total = 0;
    for (const { acc, rows } of groups.values()) {
      const keys = rows.map((t) => String(t.trade_key));
      const { data: existing } = await supabase
        .from("trades")
        .select("trade_key")
        .eq("account_id", acc.id)
        .in("trade_key", keys);
      newCount += rows.length - (existing?.length ?? 0);
      total += rows.length;
      // Si la cuenta ya tenía trades armados desde órdenes (Tradovate o lista pegada) en esas
      // fechas, se reemplazan para no contarlos dos veces.
      const opens = rows.map((t) => String(t.opened_at)).sort();
      const closes = rows.map((t) => String(t.closed_at)).sort();
      const first = opens[0];
      const last = closes[closes.length - 1];
      await supabase
        .from("trades")
        .delete()
        .eq("account_id", acc.id)
        .not("trade_key", "like", "t:%")
        .not("trade_key", "like", "v:%")
        .not("trade_key", "like", "s:%")
        .gte("opened_at", first)
        .lte("closed_at", last);
      await supabase.from("fills").delete().eq("account_id", acc.id).gte("filled_at", first).lte("filled_at", last);
      const { error } = await supabase.from("trades").upsert(rows, { onConflict: "account_id,trade_key" });
      if (error) return { error: `No se pudieron guardar los trades de ${acc.account_number}. Probá de nuevo.` };
    }
    revalidatePath("/journal", "layout");
    revalidatePath("/cuentas", "layout");
    return {
      result: {
        fillsInFile: closed.trades.length,
        newFills: newCount,
        trades: total,
        accounts: [...groups.values()].map((g) => g.acc.account_number),
        unknownAccounts: [...unknown],
        openPositions: [],
      },
    };
  }

  const parsed = parseOrders(source, timeZone);
  if (parsed.error) return { error: parsed.error };
  if (parsed.fills.length === 0) return { error: "No encontré órdenes ejecutadas." };

  const { data: accounts } = await supabase.from("accounts").select("id, account_number");
  const byNumber = new Map((accounts ?? []).map((a) => [a.account_number.trim(), a.id as string]));
  const numberById = new Map((accounts ?? []).map((a) => [a.id as string, a.account_number as string]));

  // Cuenta elegida en el formulario: obligatoria si el origen no trae la cuenta (Volumetrica).
  const chosen = chosenId;
  if (chosen && !numberById.has(chosen)) return { error: "Elegí una cuenta válida." };
  if (!chosen && parsed.fills.some((f) => !f.account_number)) {
    return { error: "Esta lista no dice de qué cuenta es: elegí la cuenta en el formulario." };
  }
  // Si el archivo trae cuentas que ya existen y no son la elegida, no se mezclan.
  if (chosen) {
    const others = [
      ...new Set(
        parsed.fills
          .map((f) => f.account_number.trim())
          .filter((n) => n && byNumber.has(n) && byNumber.get(n) !== chosen),
      ),
    ];
    if (others.length) {
      return {
        error: `El archivo es de ${others.join(", ")}, no de la cuenta elegida. Elegí "Automático" o la cuenta correcta.`,
      };
    }
  }
  const accountFor = (f: Fill) => (chosen ? chosen : byNumber.get(f.account_number));

  const unknownAccounts = [
    ...new Set(parsed.fills.filter((f) => !accountFor(f)).map((f) => f.account_number)),
  ];
  const rows = parsed.fills
    .filter((f) => accountFor(f))
    .map(({ account_number: _n, ...f }) => ({ ...f, account_id: accountFor({ account_number: _n, ...f })! }));
  let newFills = 0;
  if (rows.length) {
    // Cuenta las órdenes que ya estaban (para informar cuántas son nuevas).
    const known = new Set<string>();
    const ids = [...new Set(rows.map((r) => r.order_id))];
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await supabase
        .from("fills")
        .select("account_id, order_id")
        .in("order_id", ids.slice(i, i + 200));
      for (const f of data ?? []) known.add(`${f.account_id}|${f.order_id}`);
    }
    newFills = rows.filter((r) => !known.has(`${r.account_id}|${r.order_id}`)).length;

    // Reimportar actualiza las órdenes existentes: así se corrige la zona horaria.
    const { error } = await supabase
      .from("fills")
      .upsert(rows, { onConflict: "account_id,order_id" });
    if (error) return { error: "No se pudieron guardar las órdenes. Probá de nuevo." };
  }

  // Rearma los trades de cada cuenta afectada con todas sus ejecuciones.
  let tradeCount = 0;
  const openPositions: string[] = [];
  const touchedIds = [...new Set(rows.map((r) => r.account_id))];
  const touched = touchedIds.map((id) => numberById.get(id)!);
  for (const accountId of touchedIds) {
    const number = numberById.get(accountId)!;
    const fills = await allFills(supabase, accountId);
    const { trades, openQty } = buildTrades(fills);
    for (const [contract, qty] of Object.entries(openQty)) {
      openPositions.push(`${number} ${contract} (${qty > 0 ? "+" : ""}${qty})`);
    }
    if (trades.length) {
      const { error } = await supabase
        .from("trades")
        .upsert(
          trades.map((t) => ({ ...t, account_id: accountId })),
          { onConflict: "account_id,trade_key" },
        );
      if (error) return { error: "No se pudieron guardar los trades. Probá de nuevo." };
    }
    // Borra trades que ya no existen al rearmar (ej. si llegaron órdenes más viejas).
    const keys = new Set(trades.map((t) => t.trade_key));
    const { data: existing } = await supabase
      .from("trades")
      .select("id, trade_key")
      .eq("account_id", accountId);
    // Los trades importados ya cerrados (claves "t:", "v:" y "s:") no salen de órdenes: no se tocan.
    const stale = (existing ?? [])
      .filter((t) => !keys.has(t.trade_key) && !/^[tvs]:/.test(t.trade_key))
      .map((t) => t.id);
    if (stale.length) await supabase.from("trades").delete().in("id", stale);
    tradeCount += trades.length;
  }

  revalidatePath("/journal", "layout");
  return {
    result: {
      fillsInFile: parsed.fills.length,
      newFills,
      trades: tradeCount,
      accounts: touched,
      unknownAccounts,
      openPositions,
    },
  };
}

type Supabase = Awaited<ReturnType<typeof getUser>>["supabase"];

async function allFills(supabase: Supabase, accountId: string) {
  const out: Omit<Fill, "account_number">[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data } = await supabase
      .from("fills")
      .select("order_id, side, contract, product, qty, price, filled_at, order_type")
      .eq("account_id", accountId)
      .order("filled_at")
      .order("order_id")
      .range(from, from + page - 1);
    const rows = (data ?? []).map((f) => ({
      ...f,
      price: Number(f.price),
      filled_at: new Date(f.filled_at).toISOString(),
    })) as Omit<Fill, "account_number">[];
    out.push(...rows);
    if (rows.length < page) return out;
  }
}

export type NoteState = { ok?: boolean; error?: string };

export async function saveTradeNotes(id: string, _prev: NoteState, fd: FormData): Promise<NoteState> {
  const { supabase, user } = await getUser();
  if (!user) return { error: "Sesión vencida. Volvé a ingresar." };
  const rating = num(fd, "rating");
  if (rating != null && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) {
    return { error: "La calificación va de 1 a 5." };
  }
  const { error } = await supabase
    .from("trades")
    .update({ setup: text(fd, "setup"), notes: text(fd, "notes"), rating })
    .eq("id", id);
  if (error) return { error: "No se pudo guardar. Probá de nuevo." };
  revalidatePath("/journal", "layout");
  return { ok: true };
}

/** Marca si había un muro o suelo cerca de la entrada y si el precio reaccionó. */
export async function saveWallMark(
  id: string,
  context: WallContext | null,
  reacted: boolean | null,
): Promise<NoteState> {
  const { supabase, user } = await getUser();
  if (!user) return { error: "Sesión vencida. Volvé a ingresar." };
  const validContext = context === null || WALL_CONTEXTS.some((c) => c.value === context);
  if (!isUuid(id) || !validContext || (reacted !== null && typeof reacted !== "boolean")) {
    return { error: "Datos inválidos." };
  }
  const near = context === "favor" || context === "contra";
  const { error } = await supabase
    .from("trades")
    .update({ wall_context: context, wall_reacted: near ? reacted : null })
    .eq("id", id);
  if (error) return { error: "No se pudo guardar. Probá de nuevo." };
  revalidatePath("/journal", "layout");
  return { ok: true };
}
