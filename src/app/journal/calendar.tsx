import Link from "next/link";
import { sessionDate, type Payout, type TradeRow } from "@/lib/journal";
import { formatUsd } from "@/lib/propfirms";

const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

/** Monto corto para la grilla del celular: +675, -1,2k. */
function compact(n: number): string {
  const sign = n > 0 ? "+" : n < 0 ? "-" : "";
  const a = Math.abs(n);
  if (a < 1000) return `${sign}${Math.round(a)}`;
  return `${sign}${(a / 1000).toLocaleString("es-AR", { maximumFractionDigits: a < 10000 ? 1 : 0 })}k`;
}

const dayName = new Intl.DateTimeFormat("es-AR", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
});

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
  const adjByDay = new Map<string, number>();
  for (const p of payouts) {
    if (!p.paid_on.startsWith(month)) continue;
    const m = p.kind === "adjustment" ? adjByDay : paidByDay;
    m.set(p.paid_on, (m.get(p.paid_on) ?? 0) + p.amount);
  }
  const signedUsd = (n: number) => (n > 0 ? "+" : "") + formatUsd(n);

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
    <section className="-mx-2 flex flex-col gap-3 rounded-xl border border-zinc-800 p-2 sm:mx-0 sm:p-4">
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <p className="text-center text-sm text-zinc-400 sm:text-left">
          Total del mes:{" "}
          <span className={monthPnl > 0 ? "text-emerald-400" : monthPnl < 0 ? "text-red-400" : ""}>
            {formatUsd(monthPnl)}
          </span>
        </p>
        <div className="flex items-center justify-between gap-3">
          <Link href={hrefFor({ month: shiftMonth(month, -1) })} className={navBtn} aria-label="Mes anterior">
            ←
          </Link>
          <span className="text-center font-medium sm:w-44">{monthLabel}</span>
          <Link href={hrefFor({ month: shiftMonth(month, 1) })} className={navBtn} aria-label="Mes siguiente">
            →
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {WEEKDAYS.map((w) => (
          <div
            key={w}
            className="rounded-md bg-zinc-900 py-1 text-center text-[10px] font-medium uppercase text-zinc-500 sm:py-2 sm:text-xs sm:tracking-wider"
          >
            <span className="sm:hidden">{w.slice(0, 1)}</span>
            <span className="hidden sm:inline">{w}</span>
          </div>
        ))}
        {cells.map((day, i) => {
          if (day == null) return <div key={`e${i}`} className="min-h-14 rounded-lg border border-zinc-900 sm:min-h-24" />;
          const key = `${month}-${String(day).padStart(2, "0")}`;
          const stats = byDay.get(key);
          const paid = paidByDay.get(key);
          const adj = adjByDay.get(key);
          // En el celular retiros y ajustes son puntos de color; el monto se ve en la lista de abajo.
          const payoutTag =
            paid || adj ? (
              <>
                {paid ? (
                  <>
                    <span className="hidden rounded bg-violet-950 px-1.5 py-0.5 text-xs font-medium tabular-nums text-violet-300 lg:inline">
                      Retiro {formatUsd(paid)}
                    </span>
                    <span className="size-1.5 rounded-full bg-violet-400 lg:hidden" aria-label="Retiro" />
                  </>
                ) : null}
                {adj ? (
                  <>
                    <span className="hidden rounded bg-amber-950 px-1.5 py-0.5 text-xs font-medium tabular-nums text-amber-300 lg:inline">
                      Ajuste {signedUsd(adj)}
                    </span>
                    <span className="size-1.5 rounded-full bg-amber-400 lg:hidden" aria-label="Ajuste de saldo" />
                  </>
                ) : null}
              </>
            ) : null;
          const base =
            "flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border p-0.5 sm:min-h-24 sm:gap-1 sm:p-2";
          if (!stats) {
            return (
              <div
                key={key}
                className={`${base} ${paid ? "border-violet-800" : adj ? "border-amber-800" : "border-zinc-800"} text-zinc-400`}
              >
                <span className="text-xs font-semibold sm:text-base">{day}</span>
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
              <span className="text-xs font-semibold text-zinc-100 sm:text-base">{day}</span>
              <span className="whitespace-nowrap text-[11px] font-semibold tabular-nums sm:text-base lg:hidden">{compact(stats.pnl)}</span>
              <span className="hidden whitespace-nowrap text-lg font-semibold tabular-nums lg:inline">{formatUsd(stats.pnl)}</span>
              <span className="hidden text-xs tabular-nums opacity-80 sm:inline">
                {Math.round((stats.wins / stats.count) * 100)}%
              </span>
              {payoutTag}
            </Link>
          );
        })}
      </div>
      {/* Celular y tablet: lista de días operados con el detalle que no entra en la grilla. */}
      <ul className="flex flex-col gap-2 lg:hidden">
        {[...new Set([...byDay.keys(), ...paidByDay.keys(), ...adjByDay.keys()])]
          .sort()
          .reverse()
          .map((key) => {
            const stats = byDay.get(key);
            const paid = paidByDay.get(key);
            const adj = adjByDay.get(key);
            const label = dayName.format(new Date(`${key}T00:00:00Z`));
            const inner = (
              <>
                <span className="w-16 shrink-0 font-medium capitalize text-zinc-300">{label}</span>
                <span className="flex min-w-0 flex-1 flex-col text-xs text-zinc-500">
                  {stats && (
                    <span>
                      {stats.count} {stats.count === 1 ? "trade" : "trades"} ·{" "}
                      {Math.round((stats.wins / stats.count) * 100)}% ganadores
                    </span>
                  )}
                  {paid && <span className="text-violet-400">Retiro {formatUsd(paid)}</span>}
                  {adj && <span className="text-amber-400">Ajuste {signedUsd(adj)}</span>}
                </span>
                {stats && (
                  <span
                    className={`font-semibold tabular-nums ${stats.pnl >= 0 ? "text-emerald-400" : "text-red-400"}`}
                  >
                    {formatUsd(stats.pnl)}
                  </span>
                )}
              </>
            );
            const row = "flex items-center gap-3 rounded-lg border border-zinc-800 px-3 py-2 text-sm";
            return (
              <li key={key}>
                {stats ? (
                  <Link href={hrefFor({ view: "", from: key, to: key })} className={`${row} active:bg-zinc-900`}>
                    {inner}
                  </Link>
                ) : (
                  <div className={row}>{inner}</div>
                )}
              </li>
            );
          })}
      </ul>
      <p className="text-xs text-zinc-500">
        Días de sesión de CME. El porcentaje es la cantidad de trades ganadores del día. Los retiros
        (violeta) y ajustes de saldo (ámbar) son informativos y no suman al P&L. Tocá un día para ver sus trades.
      </p>
    </section>
  );
}
