import { getUser } from "./supabase/server";
import type { WallContext } from "./wall-stats";

export type TradeRow = {
  id: string;
  account_id: string;
  contract: string;
  product: string;
  direction: "long" | "short";
  qty: number;
  entry_price: number;
  exit_price: number;
  opened_at: string;
  closed_at: string;
  points: number;
  pnl: number;
  fills_count: number;
  setup: string | null;
  notes: string | null;
  rating: number | null;
  /** Muro o suelo cerca de la entrada; null = sin marcar. */
  wall_context: WallContext | null;
  wall_reacted: boolean | null;
};

const COLUMNS =
  "id, account_id, contract, product, direction, qty, entry_price, exit_price, opened_at, closed_at, points, pnl, fills_count, setup, notes, rating, wall_context, wall_reacted";

/**
 * Día de sesión de CME (lo que las prop firms cuentan como "día de trading"):
 * la sesión arranca a las 18:00 de Nueva York, así que lo operado después de
 * esa hora cuenta para el día siguiente.
 */
export function sessionDate(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const d = new Date(Date.UTC(get("year"), get("month") - 1, get("day")));
  if (get("hour") >= 18) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export async function listTrades(accountIds: string[]) {
  if (accountIds.length === 0) return [];
  const { supabase } = await getUser();
  const out: TradeRow[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data } = await supabase
      .from("trades")
      .select(COLUMNS)
      .in("account_id", accountIds)
      .order("closed_at", { ascending: false })
      .range(from, from + page - 1);
    const rows = (data ?? []) as TradeRow[];
    out.push(...rows.map((r) => ({ ...r, pnl: Number(r.pnl), points: Number(r.points) })));
    if (rows.length < page) return out;
  }
}

export async function getTrade(id: string) {
  const { supabase } = await getUser();
  const { data } = await supabase.from("trades").select(COLUMNS).eq("id", id).maybeSingle();
  return data as TradeRow | null;
}

export function summarize(trades: TradeRow[]) {
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl < 0);
  const sum = (ts: TradeRow[]) => ts.reduce((a, t) => a + Number(t.pnl), 0);
  const grossWin = sum(wins);
  const grossLoss = -sum(losses);
  return {
    count: trades.length,
    pnl: sum(trades),
    winRate: trades.length ? wins.length / trades.length : null,
    avgWin: wins.length ? grossWin / wins.length : null,
    avgLoss: losses.length ? -grossLoss / losses.length : null,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
    days: new Set(trades.map((t) => sessionDate(t.closed_at))).size,
  };
}

/** Suma de P&L de los trades por cuenta. */
export async function pnlByAccount(accountIds: string[]) {
  const out = new Map<string, number>();
  if (accountIds.length === 0) return out;
  const { supabase } = await getUser();
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data } = await supabase
      .from("trades")
      .select("account_id, pnl")
      .in("account_id", accountIds)
      .order("id")
      .range(from, from + page - 1);
    const rows = data ?? [];
    for (const r of rows) out.set(r.account_id, (out.get(r.account_id) ?? 0) + Number(r.pnl));
    if (rows.length < page) return out;
  }
}

export type Payout = {
  id: string;
  account_id: string;
  kind: "payout" | "adjustment";
  paid_on: string; // YYYY-MM-DD
  amount: number;
  notes: string | null;
};

async function listMovements(accountIds: string[], kind: Payout["kind"]): Promise<Payout[]> {
  if (accountIds.length === 0) return [];
  const { supabase } = await getUser();
  const { data } = await supabase
    .from("payouts")
    .select("id, account_id, kind, paid_on, amount, notes")
    .eq("kind", kind)
    .in("account_id", accountIds)
    .order("paid_on", { ascending: false });
  return ((data ?? []) as Payout[]).map((p) => ({ ...p, amount: Number(p.amount) }));
}

/** Retiros de las cuentas, del más reciente al más viejo. Vacío si la tabla todavía no existe. */
export function listPayouts(accountIds: string[]) {
  return listMovements(accountIds, "payout");
}

/** Ajustes de saldo de la prop firm (con signo), del más reciente al más viejo. */
export function listAdjustments(accountIds: string[]) {
  return listMovements(accountIds, "adjustment");
}

export function sumByAccount(payouts: Payout[]) {
  const out = new Map<string, number>();
  for (const p of payouts) out.set(p.account_id, (out.get(p.account_id) ?? 0) + p.amount);
  return out;
}

/** Saldo = inicial + P&L de trades + ajuste manual − retiros + ajustes de la prop firm. */
export function accountBalance(
  a: { id: string; starting_balance: number; balance_adjustment: number },
  pnl: Map<string, number>,
  withdrawn: Map<string, number> = new Map(),
  adjusted: Map<string, number> = new Map(),
) {
  return (
    Number(a.starting_balance) +
    (pnl.get(a.id) ?? 0) +
    Number(a.balance_adjustment ?? 0) -
    (withdrawn.get(a.id) ?? 0) +
    (adjusted.get(a.id) ?? 0)
  );
}
