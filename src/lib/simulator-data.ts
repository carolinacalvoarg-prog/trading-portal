import { getProfile } from "./profile";
import { listFirms, listPlans, type PlanRules } from "./propfirms";
import { getUser } from "./supabase/server";
import { simulate, type RulesByStage, type SimEntry, type SimState } from "./simulator";

export type Simulation = { id: string; name: string; created_at: string };

type SimAccountRow = {
  id: string;
  simulation_id: string;
  plan_id: string;
  label: string;
  cost: number;
  starting_balance: number;
  created_at: string;
};

export type SimAccount = SimAccountRow & {
  firmId: string;
  firmName: string;
  planName: string;
  rules: RulesByStage;
  state: SimState;
};

const ACCOUNT_COLUMNS = "id, simulation_id, plan_id, label, cost, starting_balance, created_at";

/** Fecha YYYY-MM-DD de hoy en la zona horaria de las preferencias. */
export async function todayForUser() {
  const { profile } = await getProfile();
  return new Intl.DateTimeFormat("en-CA", { timeZone: profile.timezone }).format(new Date());
}

/** Error si la tabla no existe (falta la migración 0009) o falla la consulta. */
export async function listSimulations() {
  const { supabase } = await getUser();
  const { data, error } = await supabase
    .from("simulations")
    .select("id, name, created_at")
    .order("created_at", { ascending: false });
  return { simulations: (data ?? []) as Simulation[], error: error != null };
}

export async function listEntries(accountIds: string[]) {
  const out: SimEntry[] = [];
  if (accountIds.length === 0) return out;
  const { supabase } = await getUser();
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase
      .from("sim_entries")
      .select("id, account_id, day, kind, amount, created_at")
      .in("account_id", accountIds)
      .order("id")
      .range(from, from + page - 1);
    // Sin todos los movimientos el estado calculado sería falso.
    if (error) throw new Error("No se pudieron leer los movimientos del simulador.");
    const rows = (data ?? []) as SimEntry[];
    out.push(...rows.map((r) => ({ ...r, amount: Number(r.amount) })));
    if (rows.length < page) return out;
  }
}

export async function rulesByPlan(planIds: string[]) {
  const out = new Map<string, RulesByStage>();
  if (planIds.length === 0) return out;
  const { supabase } = await getUser();
  const { data, error } = await supabase
    .from("plan_rules")
    .select("*")
    .in("plan_id", [...new Set(planIds)]);
  if (error) throw new Error("No se pudieron leer las reglas de los planes.");
  for (const r of (data ?? []) as (PlanRules & { plan_id: string })[]) {
    out.set(r.plan_id, { ...out.get(r.plan_id), [r.stage]: r });
  }
  return out;
}

/** Cuentas simuladas con su estado calculado. Sin simId, las de todas las simulaciones. */
export async function listSimAccounts(simId?: string): Promise<SimAccount[]> {
  const { supabase } = await getUser();
  let q = supabase.from("sim_accounts").select(ACCOUNT_COLUMNS).order("created_at").order("label");
  if (simId) q = q.eq("simulation_id", simId);
  const { data, error } = await q;
  if (error) throw new Error("No se pudieron leer las cuentas del simulador.");
  const rows = (data ?? []) as SimAccountRow[];
  const [firms, plans, rules, entries, today] = await Promise.all([
    listFirms(),
    listPlans(),
    rulesByPlan(rows.map((r) => r.plan_id)),
    listEntries(rows.map((r) => r.id)),
    todayForUser(),
  ]);
  const byAccount = new Map<string, SimEntry[]>();
  for (const e of entries) byAccount.set(e.account_id, [...(byAccount.get(e.account_id) ?? []), e]);

  return rows
    .map((r) => {
      const plan = plans.find((p) => p.id === r.plan_id);
      const firm = firms.find((f) => f.id === plan?.firm_id);
      const planRules = rules.get(r.plan_id) ?? {};
      return {
        ...r,
        cost: Number(r.cost),
        starting_balance: Number(r.starting_balance),
        firmId: firm?.id ?? "",
        firmName: firm?.name ?? "",
        planName: plan?.name ?? "",
        rules: planRules,
        state: simulate(Number(r.starting_balance), planRules, byAccount.get(r.id) ?? [], today),
      };
    })
    .sort(
      (a, b) =>
        a.firmName.localeCompare(b.firmName) ||
        a.label.localeCompare(b.label, "es", { numeric: true }),
    );
}
