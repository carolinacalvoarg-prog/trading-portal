"use client";

import { useActionState, useState } from "react";
import { Field, inputClass } from "@/components/fields";
import { addOperation, type EntryFormState } from "../actions";

export type EntryAccount = { id: string; label: string; plan: string; funded: boolean; blockedDays: string[] };

const KINDS = [
  { value: "tp", label: "TP", on: "peer-checked:border-emerald-600 peer-checked:bg-emerald-950 peer-checked:text-emerald-300" },
  { value: "sl", label: "SL", on: "peer-checked:border-red-600 peer-checked:bg-red-950 peer-checked:text-red-300" },
  { value: "be", label: "BE", on: "peer-checked:border-amber-600 peer-checked:bg-amber-950 peer-checked:text-amber-300" },
];

/** Carga rápida: fecha y cuenta quedan puestas para la próxima operación. */
export function EntryForm({ accounts, today }: { accounts: EntryAccount[]; today: string }) {
  const [day, setDay] = useState(today);
  const [accountId, setAccountId] = useState("");
  const [kind, setKind] = useState("");
  const [amount, setAmount] = useState("");
  const [state, formAction, pending] = useActionState(async (prev: EntryFormState, fd: FormData) => {
    const next = await addOperation(prev, fd);
    if (next.ok) {
      setAmount("");
      setKind("");
    }
    return next;
  }, {});
  // La cuenta elegida puede haberse perdido con la última operación.
  const selected = accounts.some((a) => a.id === accountId) ? accountId : "";

  return (
    <form action={formAction} onReset={(e) => e.preventDefault()} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Fecha">
          <input
            name="day"
            type="date"
            required
            value={day}
            onChange={(e) => setDay(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Cuenta">
          <select
            name="account_id"
            required
            value={selected}
            onChange={(e) => setAccountId(e.target.value)}
            className={inputClass}
          >
            <option value="">Elegí…</option>
            {accounts.map((a) => {
              const blocked = a.blockedDays.includes(day);
              return (
                <option key={a.id} value={a.id} disabled={blocked}>
                  {a.label} · {a.plan}
                  {a.funded ? " (fondeada)" : ""}
                  {blocked ? " (bloqueada ese día)" : ""}
                </option>
              );
            })}
          </select>
        </Field>
        <fieldset className="flex flex-col gap-1 text-sm">
          <legend className="mb-1">Resultado</legend>
          <div className="flex gap-2">
            {KINDS.map((k) => (
              <label key={k.value} className="flex-1 cursor-pointer">
                <input
                  type="radio"
                  name="kind"
                  value={k.value}
                  required
                  checked={kind === k.value}
                  onChange={() => setKind(k.value)}
                  className="peer sr-only"
                />
                <span
                  className={`block rounded-md border border-zinc-700 px-3 py-2 text-center font-medium text-zinc-400 peer-focus-visible:outline-2 ${k.on}`}
                >
                  {k.label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <Field label={kind === "sl" ? "Pérdida (USD)" : kind === "be" ? "Monto (USD, vacío = 0)" : "Ganancia (USD)"}>
          <input
            name="amount"
            inputMode={kind === "be" ? "text" : "decimal"}
            required={kind !== "be"}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium hover:bg-emerald-500 disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Agregar operación"}
        </button>
        {!pending && state.ok && <span role="status" className="text-sm text-emerald-400">{state.message}</span>}
        {!pending && state.error && <span role="alert" className="text-sm text-red-400">{state.error}</span>}
      </div>
    </form>
  );
}
