import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field, inputClass } from "@/components/fields";
import { formatUsd } from "@/lib/propfirms";
import { summarizeSim } from "@/lib/simulator";
import { listSimAccounts, listSimulations } from "@/lib/simulator-data";
import { Nav } from "../nav";
import { createSimulation } from "./actions";

async function Simulations() {
  const { simulations, error } = await listSimulations();
  if (error) {
    return (
      <p className="text-red-400">
        No se pudieron leer las simulaciones (¿falta aplicar la migración 0009_simulador?).
      </p>
    );
  }
  const accounts = simulations.length ? await listSimAccounts() : [];
  return (
    <>
      {simulations.length > 0 && (
        <ul className="flex flex-col gap-3">
          {simulations.map((sim) => {
            const s = summarizeSim(accounts.filter((a) => a.simulation_id === sim.id));
            return (
              <li key={sim.id}>
                <Link
                  href={`/simulador/${sim.id}`}
                  className="flex flex-col gap-1 rounded-lg border border-zinc-800 p-4 hover:border-zinc-600"
                >
                  <span className="font-medium">{sim.name}</span>
                  <span className="text-sm text-zinc-400">
                    {s.total === 0
                      ? "Sin challenges comprados"
                      : `${s.total} comprados · ${s.challenge} en challenge · ${s.funded} fondeadas · ${s.failed} perdidas · neto ${formatUsd(s.net)}`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <section className="flex flex-col gap-3 rounded-lg border border-zinc-800 p-4">
        <h2 className="font-medium">Nueva simulación</h2>
        <ActionForm action={createSimulation} submitLabel="Crear">
          <Field label="Nombre" help="Ej. 5 Lucid en enero. Después elegís qué challenges comprar.">
            <input name="name" required maxLength={80} className={inputClass} />
          </Field>
        </ActionForm>
      </section>
    </>
  );
}

export const metadata: Metadata = { title: "Simulador" };

export default function SimuladorPage() {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
        <div>
          <h1 className="text-2xl font-semibold">Simulador de challenges</h1>
          <p className="text-sm text-zinc-500">No se mezcla con tu journal ni con tus cuentas reales.</p>
        </div>
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <Simulations />
        </Suspense>
      </main>
    </>
  );
}
