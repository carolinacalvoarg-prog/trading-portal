"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/fields";
import type { DaysProgress } from "@/lib/payout-progress";
import { setOperated } from "./actions";

const usd = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export type TodayRow = {
  id: string;
  name: string;
  accountNumber: string;
  firmName: string;
  planName: string;
  funded: boolean;
  stageLabel: string;
  done: boolean;
  /** Último día anterior a hoy en que se marcó como operada. */
  lastDay: string | null;
  balance: number;
  startingBalance: number;
  /** Solo fondeadas con reglas de retiro. */
  payoutDays: DaysProgress | null;
};

/** Saldo y, en fondeadas, días y colchón que faltan para el retiro. */
function Stats({ r }: { r: TodayRow }) {
  const pnl = r.balance - r.startingBalance;
  const p = r.payoutDays;
  const daysOk = p != null && p.done >= p.required;
  return (
    <span className="flex shrink-0 flex-col items-end gap-0.5 text-right text-xs">
      <span className="text-sm font-medium tabular-nums text-zinc-100">{usd.format(r.balance)}</span>
      <span className={`tabular-nums ${pnl > 0 ? "text-emerald-400" : pnl < 0 ? "text-red-400" : "text-zinc-500"}`}>
        {pnl > 0 ? "+" : ""}
        {usd.format(pnl)}
      </span>
      {p && p.required > 0 && (
        <span
          className={`tabular-nums ${daysOk ? "text-emerald-400" : "text-sky-400"}`}
          title={`Cuenta ${p.criterion}${p.since ? ` desde el retiro del ${p.since}` : ""}.`}
        >
          {daysOk ? "Días para retiro ✓" : `Retiro: faltan ${p.required - p.done} días`}
        </span>
      )}
      {p?.bufferLeft != null && p.bufferLeft > 0 && (
        <span className="tabular-nums text-amber-400">Colchón: faltan {usd.format(p.bufferLeft)}</span>
      )}
    </span>
  );
}

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function lastLabel(lastDay: string | null, today: string) {
  if (!lastDay) return "Sin marcas recientes";
  const n = daysBetween(lastDay, today);
  return n === 1 ? "Operada ayer" : `Operada hace ${n} días`;
}

export function TodayChecklist({
  today,
  timeZone,
  rows,
}: {
  today: string;
  timeZone: string;
  rows: TodayRow[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(
    rows,
    (state, { id, done }: { id: string; done: boolean }) =>
      state.map((r) => (r.id === id ? { ...r, done } : r)),
  );

  // Si la página queda abierta y cambia el día, se recarga sola.
  useEffect(() => {
    const t = setInterval(() => {
      if (new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date()) !== today) {
        router.refresh();
      }
    }, 60_000);
    return () => clearInterval(t);
  }, [today, timeZone, router]);

  function toggle(row: TodayRow) {
    const done = !row.done;
    setError(null);
    startTransition(async () => {
      setOptimistic({ id: row.id, done });
      const res = await setOperated(row.id, today, done);
      if (res.error) setError(res.error);
    });
  }

  // Pendientes primero; entre ellas, las que hace más tiempo que no se operan.
  const age = (r: TodayRow) => (r.lastDay ? daysBetween(r.lastDay, today) : Infinity);
  const sorted = [...optimistic].sort(
    (a, b) => Number(a.done) - Number(b.done) || age(b) - age(a) || a.name.localeCompare(b.name),
  );
  const doneCount = optimistic.filter((r) => r.done).length;

  const title = new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${today}T12:00:00Z`));

  return (
    <>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Hoy</h1>
          <p className="text-sm capitalize text-zinc-500">{title}</p>
        </div>
        <p className="text-sm text-zinc-400">
          {doneCount} de {optimistic.length} operadas
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {sorted.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => toggle(r)}
              aria-pressed={r.done}
              className={`flex w-full items-center gap-4 rounded-lg border px-4 py-3 text-left transition ${
                r.done
                  ? "border-zinc-900 bg-zinc-950 opacity-50"
                  : "border-zinc-800 hover:border-emerald-700"
              }`}
            >
              <span
                className={`flex size-6 shrink-0 items-center justify-center rounded-md border text-sm ${
                  r.done ? "border-emerald-700 bg-emerald-950 text-emerald-300" : "border-zinc-600"
                }`}
              >
                {r.done ? "✓" : ""}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={`truncate font-medium ${r.done ? "line-through" : ""}`}>
                  {r.firmName} · {r.name}
                </span>
                <span className="truncate text-xs text-zinc-500">
                  {r.planName}
                  {r.name !== r.accountNumber && ` · ${r.accountNumber}`}
                </span>
                <span className="mt-1 flex items-center gap-2 text-xs text-zinc-500">
                  <Badge tone={r.funded ? "emerald" : "sky"}>{r.stageLabel}</Badge>
                  {r.done ? "Operada hoy" : lastLabel(r.lastDay, today)}
                </span>
              </span>
              <Stats r={r} />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
