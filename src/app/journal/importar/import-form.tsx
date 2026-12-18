"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Field, inputClass } from "@/components/fields";
import { importOrders, type ImportState } from "../actions";

export function ImportForm({
  timezoneSelect,
  accounts,
}: {
  timezoneSelect: React.ReactNode;
  accounts: { id: string; label: string }[];
}) {
  const [state, action, pending] = useActionState<ImportState, FormData>(importOrders, {});
  const r = state.result;
  return (
    <div className="flex flex-col gap-6">
      <form action={action} className="flex flex-col gap-4">
        <Field
          label="Cuenta"
          help="Obligatoria para tablas pegadas (no dicen la cuenta). Con un CSV, dejala en automático: usa el número de cuenta del archivo."
        >
          <select name="account_id" defaultValue="" className={inputClass}>
            <option value="">Automático (según el CSV)</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Pegá la tabla (Volumetrica / NYS o Wall Street Funded)" help="Copiá la tabla completa desde la web, con la fila de títulos. Si tiene varias páginas, pegalas todas juntas.">
          <textarea name="pasted" rows={8} className={`${inputClass} font-mono text-xs`} placeholder="#	Símbolo	Hora de inserción	Hora de ejecución	…" />
        </Field>
        <Field label="…o subí el CSV (Tradovate Orders, Tradesyncer o Volumetrica trades_list)">
          <input name="file" type="file" accept=".csv,.tsv,.txt,text/csv" className={inputClass} />
        </Field>
        <Field
          label="Zona horaria de las horas"
          help="La que muestra tu plataforma. Si los horarios quedan corridos, reimportá lo mismo con otra: se corrigen."
        >
          {timezoneSelect}
        </Field>
        <div className="flex items-center gap-4">
          <button
            type="submit"
            disabled={pending}
            className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium hover:bg-emerald-500 disabled:opacity-50"
          >
            {pending ? "Importando…" : "Importar"}
          </button>
          {state.error && !pending && (
            <span role="alert" className="text-sm text-red-400">
              {state.error}
            </span>
          )}
        </div>
      </form>

      {r && !pending && (
        <div className="flex flex-col gap-2 rounded-lg border border-zinc-800 p-4 text-sm">
          <p>
            {r.fillsInFile} filas leídas (órdenes o trades), {r.newFills} nuevas.{" "}
            {r.accounts.length > 0 && (
              <>
                {r.trades} trades en {r.accounts.join(", ")}.{" "}
                <Link href="/journal" className="text-sky-400">
                  Ver journal
                </Link>
              </>
            )}
          </p>
          {r.unknownAccounts.length > 0 && (
            <p className="text-amber-300">
              Estas cuentas no están cargadas y se saltearon: {r.unknownAccounts.join(", ")}.{" "}
              <Link href="/cuentas" className="text-sky-400">
                Creala en Cuentas
              </Link>{" "}
              con ese número exacto y volvé a importar.
            </p>
          )}
          {r.openPositions.length > 0 && (
            <p className="text-zinc-400">
              Posiciones que quedaron abiertas en el archivo (no se cuentan todavía):{" "}
              {r.openPositions.join(", ")}.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
