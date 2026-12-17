import { sessionDate } from "./journal";

export type PayoutRules = {
  min_trading_days: number | null;
  min_profitable_days: number | null;
  min_day_profit: number | null;
};

export type DaysProgress = {
  done: number;
  required: number;
  /** Qué cuenta como día, para el tooltip. */
  criterion: string;
  /** Último retiro: se cuenta desde el día siguiente. Null = desde el primer trade. */
  since: string | null;
};

/**
 * Días mínimos cumplidos para el próximo retiro de una cuenta fondeada.
 * Se cuentan los días de sesión CME posteriores al último retiro o, si no hubo, todos los de la
 * cuenta (la fecha de inicio cargada puede ser posterior a los trades importados). Si el plan pide días ganadores, cuentan los días con P&L igual
 * o mayor al mínimo (o mayor a 0 si no hay mínimo); si no, cuentan los días operados.
 */
export function payoutDaysProgress(
  trades: { closed_at: string; pnl: number }[],
  rules: PayoutRules | undefined,
  lastPayout: string | null,
): DaysProgress | null {
  if (!rules) return null;
  const winning = rules.min_profitable_days != null && rules.min_profitable_days > 0;
  const required = winning ? rules.min_profitable_days! : (rules.min_trading_days ?? 0);
  if (!(required > 0)) return null;

  const byDay = new Map<string, number>();
  for (const t of trades) {
    const d = sessionDate(t.closed_at);
    if (lastPayout && d <= lastPayout) continue;
    byDay.set(d, (byDay.get(d) ?? 0) + Number(t.pnl));
  }
  const min = rules.min_day_profit != null ? Number(rules.min_day_profit) : null;
  const done = winning
    ? [...byDay.values()].filter((p) => (min != null ? p >= min : p > 0)).length
    : byDay.size;
  const criterion = winning
    ? min != null
      ? `días con US$ ${min} o más de ganancia`
      : "días ganadores"
    : "días operados";
  return { done, required, criterion, since: lastPayout };
}
