import { formatUsd } from "@/lib/propfirms";
import type { summarizeSim } from "@/lib/simulator";

function Stat({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-zinc-800 p-3">
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className={`text-lg font-semibold tabular-nums ${tone}`}>{value}</dd>
    </div>
  );
}

export function SimSummary({ s }: { s: ReturnType<typeof summarizeSim> }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Stat label="En challenge" value={String(s.challenge)} tone="text-sky-300" />
      <Stat label="Fondeadas" value={String(s.funded)} tone="text-emerald-400" />
      <Stat
        label={s.failedFunded ? `Perdidas (${s.failedFunded} ya fondeadas)` : "Perdidas"}
        value={String(s.failed)}
        tone="text-red-400"
      />
      <Stat label="Aprobación" value={s.passRate == null ? "—" : `${Math.round(s.passRate * 100)}%`} />
      <Stat label="Challenges comprados" value={String(s.total)} />
      <Stat label="Gastado" value={formatUsd(s.spent)} />
      <Stat label="Retirado (tu parte)" value={formatUsd(s.withdrawn)} tone="text-violet-400" />
      <Stat
        label="Resultado neto"
        value={formatUsd(s.net)}
        tone={s.net > 0 ? "text-emerald-400" : s.net < 0 ? "text-red-400" : ""}
      />
    </dl>
  );
}
