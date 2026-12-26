import { getUser } from "./supabase/server";

export type Stage = "challenge" | "funded";
export type AccountStatus = "active" | "passed" | "failed" | "closed";
export type DrawdownType = "eod_trailing" | "intraday_trailing" | "static";

export const STAGE_LABEL: Record<Stage, string> = {
  challenge: "Challenge",
  funded: "Fondeada",
};

export const STATUS_LABEL: Record<AccountStatus, string> = {
  active: "Activa",
  passed: "Aprobada",
  failed: "Perdida",
  closed: "Cerrada",
};

export const DRAWDOWN_LABEL: Record<DrawdownType, string> = {
  eod_trailing: "Trailing al cierre (EOD)",
  intraday_trailing: "Trailing intradía",
  static: "Fijo",
};

export type PropFirm = {
  id: string;
  name: string;
  website: string | null;
  notes: string | null;
};

export type Plan = {
  id: string;
  firm_id: string;
  name: string;
  account_size: number;
  price: number | null;
  notes: string | null;
};

export type PlanRules = {
  stage: Stage;
  profit_target: number | null;
  daily_loss_limit: number | null;
  max_drawdown: number | null;
  drawdown_type: DrawdownType | null;
  drawdown_lock: number | null;
  max_contracts: number | null;
  consistency_pct: number | null;
  min_trading_days: number | null;
  min_day_profit: number | null;
  min_profitable_days: number | null;
  payout_buffer: number | null;
  payout_min_amount: number | null;
  payout_max_amount: number | null;
  payout_profit_pct: number | null;
  payout_frequency_days: number | null;
  profit_split_pct: number | null;
  notes: string | null;
};

export type Account = {
  id: string;
  plan_id: string;
  stage: Stage;
  status: AccountStatus;
  account_number: string;
  nickname: string | null;
  start_date: string;
  starting_balance: number;
  /** Ajuste manual del saldo (0 si no se corrigió). */
  balance_adjustment: number;
  notes: string | null;
};

type NumericRule = Exclude<keyof PlanRules, "stage" | "drawdown_type" | "notes">;

/** Campos numéricos de reglas, en el orden en que se muestran. */
export const RULE_FIELDS: {
  key: NumericRule;
  label: string;
  unit: "usd" | "pct" | "int";
  stages: Stage[];
  help?: string;
}[] = [
  { key: "profit_target", label: "Objetivo de ganancia", unit: "usd", stages: ["challenge"] },
  { key: "daily_loss_limit", label: "Pérdida diaria máxima", unit: "usd", stages: ["challenge", "funded"] },
  { key: "max_drawdown", label: "Drawdown máximo", unit: "usd", stages: ["challenge", "funded"] },
  {
    key: "drawdown_lock",
    label: "Trailing se congela en (saldo)",
    unit: "usd",
    stages: ["challenge", "funded"],
    help: "Ej. 50.100 en una de 50K",
  },
  { key: "max_contracts", label: "Contratos máximos", unit: "int", stages: ["challenge", "funded"] },
  {
    key: "consistency_pct",
    label: "Consistencia (% máx. del mejor día)",
    unit: "pct",
    stages: ["challenge", "funded"],
  },
  { key: "min_trading_days", label: "Días mínimos de trading", unit: "int", stages: ["challenge", "funded"] },
  {
    key: "min_day_profit",
    label: "Ganancia mínima para día ganador",
    unit: "usd",
    stages: ["challenge", "funded"],
  },
  { key: "min_profitable_days", label: "Días ganadores para retiro", unit: "int", stages: ["funded"] },
  {
    key: "payout_buffer",
    label: "Colchón antes de retirar",
    unit: "usd",
    stages: ["funded"],
    help: "Ganancia que tiene que quedar en la cuenta",
  },
  { key: "payout_min_amount", label: "Retiro mínimo", unit: "usd", stages: ["funded"] },
  { key: "payout_max_amount", label: "Retiro máximo", unit: "usd", stages: ["funded"] },
  {
    key: "payout_profit_pct",
    label: "Retiro máximo (% de la ganancia)",
    unit: "pct",
    stages: ["funded"],
    help: "Ej. 50: con 1.300 de ganancia, hasta 650",
  },
  { key: "payout_frequency_days", label: "Días entre retiros", unit: "int", stages: ["funded"] },
  { key: "profit_split_pct", label: "Profit split (% para vos)", unit: "pct", stages: ["funded"] },
];

const usd = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

export function formatUsd(n: number | null | undefined) {
  return n == null ? "—" : usd.format(Number(n));
}

export function formatRule(unit: "usd" | "pct" | "int", v: number | null) {
  if (v == null) return "—";
  if (unit === "usd") return formatUsd(v);
  if (unit === "pct") return `${Number(v)}%`;
  return String(v);
}

export async function listFirms() {
  const { supabase } = await getUser();
  const { data } = await supabase
    .from("prop_firms")
    .select("id, name, website, notes")
    .order("name");
  return (data ?? []) as PropFirm[];
}

export async function getFirm(id: string) {
  const { supabase } = await getUser();
  const { data } = await supabase
    .from("prop_firms")
    .select("id, name, website, notes")
    .eq("id", id)
    .maybeSingle();
  return data as PropFirm | null;
}

export async function listPlans(firmId?: string) {
  const { supabase } = await getUser();
  let q = supabase
    .from("plans")
    .select("id, firm_id, name, account_size, price, notes")
    .order("account_size");
  if (firmId) q = q.eq("firm_id", firmId);
  const { data } = await q;
  return (data ?? []) as Plan[];
}

export async function getPlan(id: string) {
  const { supabase } = await getUser();
  const [{ data: plan }, { data: rules }] = await Promise.all([
    supabase
      .from("plans")
      .select("id, firm_id, name, account_size, price, notes")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("plan_rules").select("*").eq("plan_id", id),
  ]);
  if (!plan) return null;
  const byStage = Object.fromEntries(
    ((rules ?? []) as PlanRules[]).map((r) => [r.stage, r]),
  ) as Partial<Record<Stage, PlanRules>>;
  return { plan: plan as Plan, rules: byStage };
}

export async function listAccounts() {
  const { supabase } = await getUser();
  const base = "id, plan_id, stage, status, account_number, nickname, start_date, starting_balance, notes";
  const full = await supabase
    .from("accounts")
    .select(`${base}, balance_adjustment`)
    .order("start_date", { ascending: false });
  // Sin la migración 0005 todavía no existe balance_adjustment.
  const data: unknown[] | null = full.error
    ? (await supabase.from("accounts").select(base).order("start_date", { ascending: false })).data
    : full.data;
  return ((data ?? []) as Partial<Account>[]).map((a) => ({
    ...a,
    starting_balance: Number(a.starting_balance),
    balance_adjustment: Number(a.balance_adjustment ?? 0),
  })) as Account[];
}
