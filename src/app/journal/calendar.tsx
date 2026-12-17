import Link from "next/link";
import { sessionDate, type Payout, type TradeRow } from "@/lib/journal";
import { formatUsd } from "@/lib/propfirms";

const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/** Calendario mensual con P&L y % de trades ganadores por día de sesión. */
export function JournalCalendar({
  trades,
  payouts = [],
  month,
  hrefFor,
}: {
  trades: TradeRow[];
  payouts?: Payout[];
  month: string; // YYYY-MM
  hrefFor: (params: Record<string, string>) => string;
}) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = first.getUTCDay();

  const byDay = new Map<string, { pnl: number; wins: number; count: number }>();
  for (const t of trades) {
    const d = sessionDate(t.closed_at);
    if (!d.startsWith(month)) continue;
    const cur = byDay.get(d) ?? { pnl: 0, wins: 0, count: 0 };
    cur.pnl += Number(t.pnl);
    cur.count += 1;
    if (Number(t.pnl) > 0) cur.wins += 1;
    byDay.set(d, cur);
  }

  const paidByDay = new Map<string, number>();
  for (const p of payouts) {
    if (p.paid_on.startsWith(month)) paidByDay.set(p.paid_on, (paidByDay.get(p.paid_on) ?? 0) + p.amount);
  }

  const cells: (number | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(null);

  const rawLabel = new Intl.DateTimeFormat("es-AR", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(first);
  const monthLabel = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);
  const monthPnl = [...byDay.values()].reduce((a, d) => a + d.pnl, 0);
  const navBtn =
    "rounded-md border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-900";

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-800 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-400">
          Total del mes:{" "}
          <span className={monthPnl > 0 ? "text-emerald-400" : monthPnl < 0 ? "text-red-400" : ""}>
            {formatUsd(monthPnl)}
          </span>
        </p>
        <div className="flex items-center gap-3">
          <Link href={hrefFor({ month: shiftMonth(month, -1) })} className={navBtn} aria-label="Mes anterior">
            ←
          </Link>
          <span className="w-44 text-center font-medium">{monthLabel}</span>
          <Link href={hrefFor({ month: shiftMonth(month, 1) })} className={navBtn} aria-label="Mes siguiente">
            →
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-2">
        {WEEKDAYS.map((w) => (
          <div
            key={w}
            className="rounded-md bg-zinc-900 py-2 text-center text-xs font-medium uppercase tracking-wider text-zinc-500"
          >
            {w}
          </div>
        ))}
        {cells.map((day, i) => {
          if (day == null) return <div key={`e${i}`} className="min-h-24 rounded-lg border border-zinc-900" />;
          const key = `${month}-${String(day).padStart(2, "0")}`;
          const stats = byDay.get(key);
          const paid = paidByDay.get(key);
          const payoutTag = paid ? (
            <span className="rounded bg-violet-950 px-1.5 py-0.5 text-xs font-medium tabular-nums text-violet-300">
              Retiro {formatUsd(paid)}
            </span>
          ) : null;
          const base = "flex min-h-24 flex-col items-center justify-center gap-1 rounded-lg border p-2";
          if (!stats) {
            return (
              <div
                key={key}
                className={`${base} ${paid ? "border-violet-800" : "border-zinc-800"} text-zinc-400`}
              >
                <span className="font-semibold">{day}</span>
                {payoutTag}
              </div>
            );
          }
          const up = stats.pnl >= 0;
          const tone = up
            ? "border-emerald-800 bg-emerald-950/40 text-emerald-400 hover:bg-emerald-950/70"
            : "border-red-900 bg-red-950/40 text-red-400 hover:bg-red-950/70";
          return (
            <Link
              key={key}
              href={hrefFor({ view: "", from: key, to: key })}
              className={`${base} ${tone}`}
              title={`${stats.count} trades`}
            >
              <span className="font-semibold text-zinc-100">{day}</span>
              <span className="text-base font-semibold tabular-nums sm:text-lg">{formatUsd(stats.pnl)}</span>
              <span className="text-xs tabular-nums opacity-80">
                {Math.round((stats.wins / stats.count) * 100)}%
              </span>
              {payoutTag}
            </Link>
          );
        })}
      </div>
      <p className="text-xs text-zinc-500">
        Días de sesión de CME. El porcentaje es la cantidad de trades ganadores del día. Los retiros
        (en violeta) son informativos y no suman al P&L. Tocá un día para ver sus trades.
      </p>
    </section>
  );
}
