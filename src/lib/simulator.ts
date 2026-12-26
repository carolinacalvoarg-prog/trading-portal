import type { PlanRules, Stage } from "./propfirms";

/**
 * Motor del simulador: recorre los movimientos de una cuenta en orden y calcula
 * etapa, saldo, drawdown y estado. Nada de esto se guarda, así que corregir o borrar
 * un movimiento viejo recalcula todo lo que vino después.
 */

export type EntryKind = "tp" | "sl" | "be" | "payout";
export type SimStatus = "challenge" | "funded" | "failed";

export const ENTRY_LABEL: Record<EntryKind, string> = {
  tp: "TP",
  sl: "SL",
  be: "BE",
  payout: "Retiro",
};

export const SIM_STATUS_LABEL: Record<SimStatus, string> = {
  challenge: "En challenge",
  funded: "Fondeada",
  failed: "Perdida",
};

export type SimEntry = {
  id: string;
  account_id: string;
  day: string; // YYYY-MM-DD
  kind: EntryKind;
  /** P&L con signo; en los retiros, el monto retirado (positivo). */
  amount: number;
  created_at: string;
};

export type RulesByStage = Partial<Record<Stage, PlanRules>>;

export type EntryResult = SimEntry & {
  stage: Stage;
  /** Saldo después del movimiento. */
  balance: number;
  /** Por qué no cuenta (cuenta perdida, día bloqueado, retiro que no cumple). Null = cuenta. */
  ignored: string | null;
  /** Qué provocó este movimiento. */
  event: "passed" | "failed" | "blocked" | null;
};

export type PayoutStatus = {
  daysDone: number;
  daysRequired: number;
  /** Lo que falta para poder retirar, en texto. Vacío = se puede. */
  missing: string[];
  /** Mayor monto que aceptan las reglas cargadas. 0 si no se puede retirar. */
  max: number;
  min: number | null;
  /** % de cada retiro que le queda a la trader (100 si el plan no lo tiene cargado). */
  splitPct: number;
};

export type SimState = {
  status: SimStatus;
  /** Etapa en la que está o en la que se perdió. */
  stage: Stage;
  startingBalance: number;
  balance: number;
  /** Saldo en el que se pierde la cuenta. Null si el plan no tiene drawdown cargado. */
  floor: number | null;
  /** Saldo al que hay que llegar en el challenge. */
  target: number | null;
  /** Lo que falta para fondearse, en texto (solo en challenge). */
  missing: string[];
  payout: PayoutStatus | null;
  /** Días bloqueados por pérdida diaria. */
  blockedDays: string[];
  passed: boolean;
  passedOn: string | null;
  failedOn: string | null;
  withdrawnGross: number;
  /** Lo que recibe la trader después del profit split. */
  withdrawnNet: number;
  entries: EntryResult[];
};

const n = (v: number | null | undefined) => (v == null ? null : Number(v));
const positive = (v: number | null | undefined) => (v != null && Number(v) > 0 ? Number(v) : null);
const cents = (v: number) => Math.round(v * 100) / 100;
const usd = (v: number) =>
  `US$ ${v.toLocaleString("es-AR", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const plural = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

export function dayLabel(day: string) {
  const [, m, d] = day.split("-");
  return `${Number(d)}/${Number(m)}`;
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

export function sortEntries<T extends Pick<SimEntry, "day" | "created_at" | "id">>(entries: T[]): T[] {
  return [...entries].sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      Date.parse(a.created_at) - Date.parse(b.created_at) ||
      a.id.localeCompare(b.id),
  );
}

/** Lo que cambia al pasar de etapa: la fondeada arranca de cero. */
function newStage(start: number, rules: PlanRules | undefined) {
  const dd = positive(rules?.max_drawdown);
  return {
    balance: start,
    peak: start,
    floor: dd == null ? null : start - dd,
    /** P&L por día de la etapa. */
    days: new Map<string, number>(),
    lastPayout: null as string | null,
  };
}

/** Sube el piso del trailing según el saldo máximo; se congela en drawdown_lock. */
function trail(s: ReturnType<typeof newStage>, rules: PlanRules | undefined) {
  const dd = positive(rules?.max_drawdown);
  if (dd == null || s.floor == null) return;
  s.peak = Math.max(s.peak, s.balance);
  const lock = positive(rules?.drawdown_lock);
  const next = lock == null ? s.peak - dd : Math.min(s.peak - dd, lock);
  s.floor = Math.max(s.floor, next);
}

function challengeMissing(s: ReturnType<typeof newStage>, start: number, rules: PlanRules | undefined) {
  const target = positive(rules?.profit_target);
  if (target == null) return ["cargar el objetivo de ganancia en el plan"];
  const out: string[] = [];
  const profit = cents(s.balance - start);
  if (profit < target) out.push(`${usd(cents(target - profit))} para el objetivo`);

  const minDay = n(rules?.min_day_profit);
  const days = [...s.days.values()].filter((p) => minDay == null || p >= minDay).length;
  const required = n(rules?.min_trading_days) ?? 0;
  if (days < required) out.push(plural(required - days, "día de trading", "días de trading"));

  const pct = positive(rules?.consistency_pct);
  const best = Math.max(0, ...s.days.values());
  if (pct != null && profit >= target && cents((best / profit) * 100) > pct) {
    const needed = cents((best * 100) / pct);
    out.push(`${usd(cents(needed - profit))} más por consistencia (tu mejor día supera el ${pct}%)`);
  }
  return out;
}

function payoutStatus(
  s: ReturnType<typeof newStage>,
  start: number,
  rules: PlanRules | undefined,
  /** Día del retiro, para la regla de días entre retiros. */
  day: string,
): PayoutStatus {
  const missing: string[] = [];
  const profit = cents(s.balance - start);
  // Mismo criterio que Cuentas: si el plan pide días ganadores cuentan esos; si no, los operados.
  const winning = positive(rules?.min_profitable_days);
  const minDay = n(rules?.min_day_profit);
  const required = winning ?? n(rules?.min_trading_days) ?? 0;
  const cycle = [...s.days].filter(([d]) => s.lastPayout == null || d > s.lastPayout).map(([, p]) => p);
  const done =
    winning == null ? cycle.length : cycle.filter((p) => (minDay != null ? p >= minDay : p > 0)).length;
  if (done < required) {
    const k = required - done;
    missing.push(
      winning == null
        ? plural(k, "día operado", "días operados")
        : plural(k, "día ganador", "días ganadores") + (minDay != null ? ` de ${usd(minDay)} o más` : ""),
    );
  }

  const buffer = positive(rules?.payout_buffer);
  if (buffer != null && profit < buffer) missing.push(`${usd(cents(buffer - profit))} para el colchón`);

  const every = positive(rules?.payout_frequency_days);
  if (every != null && s.lastPayout != null) {
    const left = every - daysBetween(s.lastPayout, day);
    if (left > 0) missing.push(`esperar ${plural(left, "día", "días")} desde el último retiro`);
  }

  const pct = positive(rules?.consistency_pct);
  const cycleProfit = cycle.reduce((a, p) => a + p, 0);
  const best = Math.max(0, ...cycle);
  if (pct != null && best > 0 && (cycleProfit <= 0 || cents((best / cycleProfit) * 100) > pct)) {
    missing.push(`cumplir la consistencia (el mejor día supera el ${pct}% de la ganancia)`);
  }

  // Nunca más que la ganancia, y el saldo que queda tiene que estar por encima del drawdown.
  const room = s.floor == null ? profit : Math.min(profit, cents(s.balance - s.floor - 0.01));
  const cap = positive(rules?.payout_max_amount);
  const profitPct = positive(rules?.payout_profit_pct);
  const share = profitPct == null ? profit : Math.floor(profit * profitPct) / 100;
  const max = Math.max(0, Math.min(room, share, cap ?? Infinity));
  const min = positive(rules?.payout_min_amount);
  if (max <= 0) missing.push("tener ganancia para retirar");
  else if (min != null && max < min) missing.push(`llegar al retiro mínimo de ${usd(min)}`);

  return { daysDone: done, daysRequired: required, missing, max: missing.length ? 0 : max, min, splitPct: n(rules?.profit_split_pct) ?? 100 };
}

/**
 * @param today Día actual (YYYY-MM-DD): si el último movimiento es de un día anterior, ese día
 * ya cerró y el trailing EOD se muestra actualizado.
 */
export function simulate(
  startingBalance: number,
  rules: RulesByStage,
  entries: SimEntry[],
  today: string,
): SimState {
  const start = Number(startingBalance);
  let stage: Stage = "challenge";
  let s = newStage(start, rules.challenge);
  let failedOn: string | null = null;
  let passedOn: string | null = null;
  let day: string | null = null;
  let blocked = false;
  const blockedDays: string[] = [];
  let gross = 0;
  let net = 0;
  const out: EntryResult[] = [];

  const closeDay = () => {
    if (rules[stage]?.drawdown_type === "eod_trailing") trail(s, rules[stage]);
  };

  for (const e of sortEntries(entries)) {
    const amount = Number(e.amount);
    if (e.day !== day) {
      if (day != null && !failedOn) closeDay();
      day = e.day;
      blocked = false;
    }
    const row: EntryResult = { ...e, amount, stage, balance: s.balance, ignored: null, event: null };
    out.push(row);

    if (failedOn) {
      row.ignored = `La cuenta se perdió el ${dayLabel(failedOn)}.`;
      continue;
    }

    const r: PlanRules | undefined = rules[stage];
    if (e.kind === "payout") {
      if (stage !== "funded") {
        row.ignored = "La cuenta todavía no estaba fondeada.";
        continue;
      }
      const p = payoutStatus(s, start, r, e.day);
      if (p.missing.length) row.ignored = `No se puede retirar. Falta: ${p.missing.join("; ")}.`;
      else if (p.min != null && amount < p.min) row.ignored = `El retiro mínimo es ${usd(p.min)}.`;
      else if (amount > p.max) row.ignored = `Lo máximo que podés retirar es ${usd(p.max)}.`;
      if (row.ignored) continue;
      s.balance = cents(s.balance - amount);
      s.lastPayout = e.day;
      gross += amount;
      net += (amount * (n(r?.profit_split_pct) ?? 100)) / 100;
      row.balance = s.balance;
      continue;
    }

    if (blocked) {
      row.ignored = `Cuenta bloqueada el ${dayLabel(e.day)} por pérdida diaria. Se puede operar desde el día siguiente.`;
      continue;
    }

    s.balance = cents(s.balance + amount);
    const dayPnl = cents((s.days.get(e.day) ?? 0) + amount);
    s.days.set(e.day, dayPnl);
    row.balance = s.balance;

    if (s.floor != null && s.balance <= s.floor) {
      failedOn = e.day;
      row.event = "failed";
      continue;
    }
    // Con solo el resultado final no se ve la ganancia abierta: el trailing intradía
    // se aproxima con el saldo después de cada operación.
    if (r?.drawdown_type === "intraday_trailing") trail(s, r);

    if (stage === "challenge" && challengeMissing(s, start, r).length === 0) {
      row.event = "passed";
      passedOn = e.day;
      stage = "funded";
      s = newStage(start, rules.funded);
      continue;
    }

    const dll = positive(r?.daily_loss_limit);
    if (dll != null && dayPnl <= -dll) {
      blocked = true;
      blockedDays.push(e.day);
      row.event = "blocked";
    }
  }
  if (day != null && day < today && !failedOn) closeDay();

  const target = positive(rules.challenge?.profit_target);
  return {
    status: failedOn ? "failed" : stage,
    stage,
    startingBalance: start,
    balance: s.balance,
    floor: s.floor,
    target: stage === "challenge" && target != null ? start + target : null,
    missing: !failedOn && stage === "challenge" ? challengeMissing(s, start, rules.challenge) : [],
    payout:
      !failedOn && stage === "funded"
        ? payoutStatus(s, start, rules.funded, day != null && day > today ? day : today)
        : null,
    blockedDays,
    passed: passedOn != null,
    passedOn,
    failedOn,
    withdrawnGross: cents(gross),
    withdrawnNet: cents(net),
    entries: out,
  };
}

export function summarizeSim(accounts: { cost: number; state: SimState }[]) {
  const count = (f: (s: SimState) => boolean) => accounts.filter((a) => f(a.state)).length;
  const passed = count((s) => s.passed);
  const failedInChallenge = count((s) => s.status === "failed" && !s.passed);
  const decided = passed + failedInChallenge;
  const spent = cents(accounts.reduce((a, x) => a + Number(x.cost), 0));
  const withdrawn = cents(accounts.reduce((a, x) => a + x.state.withdrawnNet, 0));
  return {
    total: accounts.length,
    challenge: count((s) => s.status === "challenge"),
    funded: count((s) => s.status === "funded"),
    failed: count((s) => s.status === "failed"),
    failedFunded: count((s) => s.status === "failed" && s.passed),
    /** Aprobadas sobre las que ya terminaron el challenge. */
    passRate: decided ? passed / decided : null,
    spent,
    withdrawn,
    net: cents(withdrawn - spent),
  };
}
