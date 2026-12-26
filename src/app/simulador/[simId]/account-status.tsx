import { Badge } from "@/components/fields";
import { formatUsd } from "@/lib/propfirms";
import { SIM_STATUS_LABEL, dayLabel, type SimState } from "@/lib/simulator";

const TONE = { challenge: "sky", funded: "emerald", failed: "red" } as const;

export function StatusBadge({ state, today }: { state: SimState; today: string }) {
  const blocked = state.status !== "failed" && state.blockedDays.includes(today);
  return (
    <span className="flex flex-wrap gap-1">
      <Badge tone={TONE[state.status]}>{SIM_STATUS_LABEL[state.status]}</Badge>
      {blocked && <Badge tone="amber">Bloqueada hasta mañana</Badge>}
    </span>
  );
}

/** Saldo, objetivo, margen y lo que falta. Lo usan la ficha y el detalle de la cuenta. */
export function AccountProgress({ state: s }: { state: SimState }) {
  const pnl = s.balance - s.startingBalance;
  const progress = s.target != null ? Math.min(100, Math.max(0, (pnl / (s.target - s.startingBalance)) * 100)) : null;
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-lg font-semibold tabular-nums">{formatUsd(s.balance)}</span>
        <span className={`tabular-nums ${pnl > 0 ? "text-emerald-400" : pnl < 0 ? "text-red-400" : "text-zinc-500"}`}>
          {pnl > 0 ? "+" : ""}
          {formatUsd(pnl)}
        </span>
      </p>
      {s.status === "failed" ? (
        <p className="text-zinc-400">
          Perdida el {dayLabel(s.failedOn!)} {s.passed ? "ya fondeada" : "en el challenge"}.
        </p>
      ) : (
        <>
          {progress != null && (
            <div className="h-1.5 overflow-hidden rounded bg-zinc-800">
              <div className="h-full bg-emerald-600" style={{ width: `${progress}%` }} />
            </div>
          )}
          <p className="text-zinc-400">
            {s.floor == null
              ? "Sin drawdown cargado en el plan: no se puede perder."
              : `Margen: ${formatUsd(s.balance - s.floor)} (se pierde en ${formatUsd(s.floor)})`}
          </p>
          {s.missing.length > 0 && <p className="text-zinc-400">Falta: {s.missing.join("; ")}.</p>}
          {s.payout &&
            (s.payout.missing.length > 0 ? (
              <p className="text-zinc-400">Para retirar falta: {s.payout.missing.join("; ")}.</p>
            ) : (
              <p className="text-violet-400">
                Podés retirar hasta {formatUsd(s.payout.max)}
                {s.payout.splitPct < 100 &&
                  ` (te quedan ${formatUsd((s.payout.max * s.payout.splitPct) / 100)}, el ${s.payout.splitPct}%)`}
                .
              </p>
            ))}
        </>
      )}
      {s.withdrawnGross > 0 && <p className="text-violet-400">Retirado: {formatUsd(s.withdrawnGross)}</p>}
    </div>
  );
}
