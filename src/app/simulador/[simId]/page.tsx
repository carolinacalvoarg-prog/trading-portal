import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/action-form";
import { isUuid } from "@/lib/form";
import { listFirms, listPlans } from "@/lib/propfirms";
import { summarizeSim, type SimStatus } from "@/lib/simulator";
import { listSimAccounts, listSimulations, todayForUser } from "@/lib/simulator-data";
import { Nav } from "../../nav";
import { buyChallenges, deleteSimulation } from "../actions";
import { SimSummary } from "../summary";
import { AccountProgress, StatusBadge } from "./account-status";
import { BuyForm } from "./buy-form";
import { EntryForm } from "./entry-form";

const ORDER: Record<SimStatus, number> = { funded: 0, challenge: 1, failed: 2 };

async function SimulationView({ params }: { params: Promise<{ simId: string }> }) {
  const { simId } = await params;
  if (!isUuid(simId)) notFound();
  const { simulations } = await listSimulations();
  const sim = simulations.find((s) => s.id === simId);
  if (!sim) notFound();
  const [accounts, firms, plans, today] = await Promise.all([
    listSimAccounts(simId),
    listFirms(),
    listPlans(),
    todayForUser(),
  ]);
  const groups = firms
    .map((f) => ({
      firm: f.name,
      plans: plans
        .filter((p) => p.firm_id === f.id)
        .map((p) => ({ id: p.id, name: p.name, price: p.price == null ? null : Number(p.price) })),
    }))
    .filter((g) => g.plans.length > 0);
  const open = accounts.filter((a) => a.state.status !== "failed");
  const sorted = [...accounts].sort((a, b) => ORDER[a.state.status] - ORDER[b.state.status]);
  const buy =
    groups.length > 0 ? (
      <BuyForm action={buyChallenges.bind(null, simId)} groups={groups} />
    ) : (
      <p className="text-sm text-zinc-500">
        Primero cargá una{" "}
        <Link href="/propfirms" className="text-sky-400">
          prop firm con un plan
        </Link>
        .
      </p>
    );

  return (
    <>
      <div>
        <Link href="/simulador" className="text-sm text-zinc-500 hover:text-zinc-300">
          ← Simulador
        </Link>
        <h1 className="text-2xl font-semibold">{sim.name}</h1>
      </div>

      {accounts.length === 0 ? (
        <section className="flex flex-col gap-4 rounded-lg border border-zinc-800 p-4">
          <h2 className="font-medium">Comprar challenges</h2>
          {buy}
        </section>
      ) : (
        <>
          <SimSummary s={summarizeSim(accounts)} />
          {open.length > 0 && (
            <section className="flex flex-col gap-4 rounded-lg border border-zinc-800 p-4">
              <h2 className="font-medium">Cargar operación</h2>
              <EntryForm
                today={today}
                accounts={open.map((a) => ({
                  id: a.id,
                  label: a.label,
                  plan: a.planName,
                  funded: a.state.status === "funded",
                  blockedDays: a.state.blockedDays,
                }))}
              />
            </section>
          )}
          <details className="rounded-lg border border-zinc-800 p-4">
            <summary className="cursor-pointer font-medium">Comprar más challenges</summary>
            <div className="mt-4">{buy}</div>
          </details>
          <section className="flex flex-col gap-3">
            <h2 className="font-medium">Cuentas</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {sorted.map((a) => (
                <li key={a.id}>
                  <Link
                    href={`/simulador/${simId}/${a.id}`}
                    className={`flex h-full flex-col gap-3 rounded-lg border border-zinc-800 p-4 hover:border-zinc-600 ${
                      a.state.status === "failed" ? "opacity-60" : ""
                    }`}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span>
                        <span className="block font-medium">{a.label}</span>
                        <span className="block text-xs text-zinc-500">{a.planName}</span>
                      </span>
                      <StatusBadge state={a.state} today={today} />
                    </span>
                    <AccountProgress state={a.state} />
                  </Link>
                </li>
              ))}
            </ul>
            <p className="text-xs text-zinc-500">
              Entrá a una cuenta para ver sus operaciones, corregirlas o cargar retiros. En planes con trailing
              intradía (Apex) el drawdown se calcula con el resultado de cada operación, así que es más optimista
              que el real.
            </p>
          </section>
        </>
      )}
      <div className="border-t border-zinc-800 pt-4">
        <DeleteButton
          action={deleteSimulation.bind(null, simId)}
          label="Borrar simulación"
          confirmText={`¿Borrar "${sim.name}" con todas sus cuentas y operaciones?`}
        />
      </div>
    </>
  );
}

export const metadata: Metadata = { title: "Simulador" };

export default function SimulationPage({ params }: PageProps<"/simulador/[simId]">) {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-6">
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <SimulationView params={params} />
        </Suspense>
      </main>
    </>
  );
}
