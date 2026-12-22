import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { getProfile } from "@/lib/profile";
import { Nav } from "../../nav";
import { ImportForm } from "./import-form";
import { TimeZoneSelect } from "@/components/timezone-select";
import { inputClass } from "@/components/fields";
import { listAccounts, listFirms, listPlans } from "@/lib/propfirms";

async function Form() {
  const [{ profile }, firms, plans, accounts] = await Promise.all([
    getProfile(),
    listFirms(),
    listPlans(),
    listAccounts(),
  ]);
  const firmOf = (planId: string) =>
    firms.find((f) => f.id === plans.find((p) => p.id === planId)?.firm_id)?.name ?? "";
  const options = accounts
    .filter((a) => a.status === "active")
    .map((a) => ({ id: a.id, label: `${firmOf(a.plan_id)} · ${a.nickname ?? a.account_number}` }))
    .sort((x, y) => x.label.localeCompare(y.label));
  return (
    <ImportForm
      accounts={options}
      timezoneSelect={
        <TimeZoneSelect name="timezone" defaultValue={profile.timezone} className={inputClass} />
      }
    />
  );
}

export const metadata: Metadata = { title: "Importar trades" };

export default function ImportPage() {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 p-4 sm:p-6">
        <div>
          <Link href="/journal" className="text-sm text-zinc-500 hover:text-zinc-300">
            ← Journal
          </Link>
          <h1 className="text-2xl font-semibold">Importar órdenes</h1>
          <p className="text-sm text-zinc-500">
            Tradovate: Orders → exportar CSV. Tradesyncer: exportá los trades a CSV (trae todas las cuentas; las horas se leen en la zona elegida). Volumetrica (NYS Markets): subí el CSV de
            trades (trades_list, horas en UTC, P&L neto) o pegá la lista de órdenes eligiendo la cuenta. Se toman solo las órdenes ejecutadas y se
            arman los trades (de posición 0 a 0). Podés importar el mismo período varias veces
            sin duplicar. Si elegiste mal la zona horaria, volvé a importar el mismo archivo con la correcta y se corrigen los horarios.
          </p>
        </div>
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <Form />
        </Suspense>
      </main>
    </>
  );
}
