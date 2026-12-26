"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { isUuid, num, text } from "@/lib/form";
import { simulate, type EntryKind, type SimEntry } from "@/lib/simulator";
import { listEntries, rulesByPlan, todayForUser } from "@/lib/simulator-data";
import { getUser } from "@/lib/supabase/server";

export type EntryFormState = FormState & { message?: string };

const SESSION_ERROR = { error: "Sesión vencida. Volvé a ingresar." };
const SAVE_ERROR = { error: "No se pudo guardar. Probá de nuevo." };
const MAX_QTY = 50;

const refresh = () => revalidatePath("/simulador", "layout");

export async function createSimulation(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  const name = text(fd, "name");
  if (!name) return { error: "Poné un nombre." };
  const { data, error } = await supabase.from("simulations").insert({ name }).select("id").single();
  if (error) return SAVE_ERROR;
  refresh();
  redirect(`/simulador/${data.id}`);
}

export async function deleteSimulation(id: string): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  if (!isUuid(id)) return { error: "Simulación inválida." };
  const { error } = await supabase.from("simulations").delete().eq("id", id);
  if (error) return { error: "No se pudo borrar. Probá de nuevo." };
  refresh();
  redirect("/simulador");
}

/** Compra N challenges de un plan: crea una cuenta numerada por cada uno. */
export async function buyChallenges(simId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  const planId = text(fd, "plan_id");
  if (!isUuid(simId) || !isUuid(planId)) return { error: "Elegí el challenge." };
  const qty = num(fd, "qty");
  if (qty == null || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
    return { error: `La cantidad tiene que ser de 1 a ${MAX_QTY}.` };
  }
  const cost = num(fd, "cost");
  if (cost == null || !Number.isFinite(cost) || cost < 0) {
    return { error: "Poné el precio de cada challenge (0 si no querés contarlo)." };
  }

  const [{ data: plan }, rules, { data: existing, error: readError }] = await Promise.all([
    supabase.from("plans").select("firm_id, account_size").eq("id", planId).maybeSingle(),
    rulesByPlan([planId]),
    supabase.from("sim_accounts").select("label").eq("simulation_id", simId),
  ]);
  if (!plan) return { error: "Elegí el challenge." };
  if (readError) return SAVE_ERROR;
  const challenge = rules.get(planId)?.challenge;
  if (!challenge?.profit_target || !challenge.max_drawdown) {
    return { error: "A ese plan le falta el objetivo o el drawdown del challenge. Cargalos en Prop firms." };
  }
  const { data: firm } = await supabase.from("prop_firms").select("name").eq("id", plan.firm_id).maybeSingle();
  const prefix = firm?.name ?? "Cuenta";
  const last = Math.max(
    0,
    ...(existing ?? [])
      .filter((a) => a.label.startsWith(`${prefix} `))
      .map((a) => Number(a.label.slice(prefix.length + 1)) || 0),
  );
  const { error } = await supabase.from("sim_accounts").insert(
    Array.from({ length: qty }, (_, i) => ({
      simulation_id: simId,
      plan_id: planId,
      label: `${prefix} ${last + i + 1}`,
      cost,
      starting_balance: Number(plan.account_size),
    })),
  );
  if (error) return SAVE_ERROR;
  refresh();
  return { ok: true };
}

export async function deleteSimAccount(id: string, simId: string): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  if (!isUuid(id) || !isUuid(simId)) return { error: "Cuenta inválida." };
  const { error } = await supabase.from("sim_accounts").delete().eq("id", id);
  if (error) return { error: "No se pudo borrar. Probá de nuevo." };
  refresh();
  redirect(`/simulador/${simId}`);
}

function parseEntry(fd: FormData, kind: string | null) {
  const day = text(fd, "day");
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) {
    return { error: "Poné la fecha." };
  }
  if (kind !== "tp" && kind !== "sl" && kind !== "be" && kind !== "payout") {
    return { error: "Elegí el resultado: TP, SL o BE." };
  }
  let amount = num(fd, "amount");
  if (amount == null && kind === "be") amount = 0;
  if (amount == null || !Number.isFinite(amount)) return { error: "Poné el monto en dólares." };
  // El signo sale del resultado; solo el BE puede quedar a favor o en contra.
  if (kind === "sl") amount = -Math.abs(amount);
  else if (kind !== "be") amount = Math.abs(amount);
  if (amount === 0 && kind !== "be") return { error: "El monto tiene que ser distinto de 0." };
  return { day, kind: kind as EntryKind, amount: Math.round(amount * 100) / 100 };
}

/** Valida el movimiento contra las reglas (replay completo) y arma el aviso si cambió el estado. */
async function check(accountId: string, build: (entries: SimEntry[]) => { entries: SimEntry[]; id: string }) {
  const { supabase } = await getUser();
  const { data: account } = await supabase
    .from("sim_accounts")
    .select("label, plan_id, starting_balance")
    .eq("id", accountId)
    .maybeSingle();
  if (!account) return { error: "Elegí la cuenta." };
  const [entries, rules, today] = await Promise.all([
    listEntries([accountId]),
    rulesByPlan([account.plan_id]),
    todayForUser(),
  ]);
  const next = build(entries);
  const state = simulate(account.starting_balance, rules.get(account.plan_id) ?? {}, next.entries, today);
  const row = state.entries.find((e) => e.id === next.id);
  if (!row) return { error: "No se encontró el movimiento." };
  if (row.ignored) return { error: row.ignored };
  const message =
    row.event === "passed"
      ? `Guardado. ${account.label} pasó a fondeada.`
      : row.event === "failed"
        ? `Guardado. ${account.label} tocó el drawdown y se perdió.`
        : row.event === "blocked"
          ? `Guardado. ${account.label} llegó a la pérdida diaria: queda bloqueada hasta el día siguiente.`
          : "Guardado.";
  return { message };
}

async function insertEntry(accountId: string | null, fd: FormData, kind: string | null): Promise<EntryFormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  if (!isUuid(accountId)) return { error: "Elegí la cuenta." };
  const entry = parseEntry(fd, kind);
  if ("error" in entry) return { error: entry.error };
  const checked = await check(accountId, (entries) => ({
    id: "nuevo",
    entries: [
      ...entries,
      // Va última en su día, igual que cuando se guarda.
      { ...entry, id: "nuevo", account_id: accountId, created_at: "9999-01-01T00:00:00Z" },
    ],
  }));
  if ("error" in checked) return { error: checked.error };
  const { error } = await supabase.from("sim_entries").insert({ account_id: accountId, ...entry });
  if (error) return SAVE_ERROR;
  refresh();
  return { ok: true, message: checked.message };
}

export async function addOperation(_prev: EntryFormState, fd: FormData): Promise<EntryFormState> {
  const kind = text(fd, "kind");
  return insertEntry(text(fd, "account_id"), fd, kind === "payout" ? null : kind);
}

export async function addSimPayout(accountId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  return insertEntry(accountId, fd, "payout");
}

export async function updateEntry(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  if (!isUuid(id)) return { error: "Movimiento inválido." };
  const { data: current } = await supabase
    .from("sim_entries")
    .select("account_id, kind")
    .eq("id", id)
    .maybeSingle();
  if (!current) return { error: "No se encontró el movimiento." };
  const wanted = text(fd, "kind");
  // Un retiro sigue siendo retiro y una operación sigue siendo operación.
  const kind = current.kind === "payout" ? "payout" : wanted === "payout" ? null : wanted;
  const entry = parseEntry(fd, kind);
  if ("error" in entry) return { error: entry.error };
  const checked = await check(current.account_id, (entries) => ({
    id,
    entries: entries.map((e) => (e.id === id ? { ...e, ...entry } : e)),
  }));
  if ("error" in checked) return { error: checked.error };
  const { error } = await supabase.from("sim_entries").update(entry).eq("id", id);
  if (error) return SAVE_ERROR;
  refresh();
  return { ok: true };
}

export async function deleteEntry(id: string): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  if (!isUuid(id)) return { error: "Movimiento inválido." };
  const { error } = await supabase.from("sim_entries").delete().eq("id", id);
  if (error) return { error: "No se pudo borrar. Probá de nuevo." };
  refresh();
  return { ok: true };
}
