"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Field, inputClass } from "@/components/fields";
import { importTradovate, type ImportState } from "../actions";

export function ImportForm({ timezones, defaultTz }: { timezones: string[]; defaultTz: string }) {
  const [state, action, pending] = useActionState<ImportState, FormData>(importTradovate, {});
  const r = state.result;
  return (
    <div className="flex flex-col gap-6">
      <form action={action} className="flex flex-col gap-4">
        <Field label="CSV de Tradovate (Orders)">
          <input name="file" type="file" accept=".csv,text/csv" required className={inputClass} />
        </Field>
        <Field
          label="Zona horaria de las horas del CSV"
          help="La que tenés configurada en Tradovate. Si los horarios quedan corridos, reimportá con otra."
        >
          <select name="timezone" defaultValue={defaultTz} className={inputClass}>
            {timezones.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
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
            {r.fillsInFile} órdenes ejecutadas en el archivo, {r.newFills} nuevas.{" "}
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
