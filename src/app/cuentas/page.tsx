import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import {
  STAGE_LABEL,
  STATUS_LABEL,
  listAccounts,
  listFirms,
  listPlans,
  type AccountStatus,
  type Stage,
} from "@/lib/propfirms";
import {
  accountBalance,
  listAdjustments,
  listPayouts,
  listTrades,
  pnlByAccount,
  sumByAccount,
} from "@/lib/journal";
import { payoutDaysProgress, type PayoutRules } from "@/lib/payout-progress";
import { getUser } from "@/lib/supabase/server";
import { Nav } from "../nav";
import { AccountFields } from "./account-fields";
import { AccountsTable } from "./accounts-table";
import { createAccount } from "./actions";

type Search = { [key: string]: string | string[] | undefined };

function Chip({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`shrink-0 rounded-full border px-3 py-1 text-xs ${
        active
          ? "border-emerald-600 bg-emerald-950 text-emerald-300"
          : "border-zinc-700 text-zinc-400 hover:text-zinc-100"
      }`}
    >
      {children}
    </Link>
  );
}

async function Accounts({ searchParams }: { searchParams: Promise<Search> }) {
  const [params, firms, plans, accounts] = await Promise.all([
    searchParams,
    listFirms(),
    listPlans(),
    listAccounts(),
  ]);

  const firmFilter = typeof params.firm === "string" ? params.firm : "";
  const stageFilter = typeof params.stage === "string" ? params.stage : "";
  // Por defecto se ven solo las activas.
  const statusFilter = typeof params.status === "string" ? params.status : "active";

  const planById = new Map(plans.map((p) => [p.id, p]));
  const filtered = accounts.filter((a) => {
    const plan = planById.get(a.plan_id);
    return (
      (!firmFilter || plan?.firm_id === firmFilter) &&
      (!stageFilter || a.stage === stageFilter) &&
      (statusFilter === "all" || a.status === statusFilter)
    );
  });

  const ids = filtered.map((a) => a.id);
  const funded = filtered.filter((a) => a.stage === "funded");
  const { supabase } = await getUser();
  const [pnl, payouts, adjustments, fundedTrades, { data: fundedRules }] = await Promise.all([
    pnlByAccount(ids),
    listPayouts(ids),
    listAdjustments(ids),
    listTrades(funded.map((a) => a.id)),
    supabase
      .from("plan_rules")
      .select("plan_id, min_trading_days, min_profitable_days, min_day_profit, payout_buffer")
      .eq("stage", "funded")
      .in("plan_id", [...new Set(funded.map((a) => a.plan_id))]),
  ]);
  const withdrawn = sumByAccount(payouts);
  const adjusted = sumByAccount(adjustments);
  const rulesByPlan = new Map(
    ((fundedRules ?? []) as (PayoutRules & { plan_id: string })[]).map((r) => [r.plan_id, r]),
  );
  // listPayouts viene ordenado del más reciente al más viejo.
  const lastPayout = new Map<string, string>();
  for (const p of payouts) if (!lastPayout.has(p.account_id)) lastPayout.set(p.account_id, p.paid_on);

  const url = (over: Record<string, string>) => {
    const q = new URLSearchParams(
      Object.entries({ firm: firmFilter, stage: stageFilter, status: statusFilter, ...over }).filter(
        ([k, v]) => v && !(k === "status" && v === "active"),
      ),
    );
    const s = q.toString();
    return s ? `/cuentas?${s}` : "/cuentas";
  };

  if (firms.length === 0 || plans.length === 0) {
    return (
      <p className="text-zinc-500">
        Para cargar cuentas primero creá una{" "}
        <Link href="/propfirms" className="text-sky-400">
          prop firm y un plan
        </Link>
        .
      </p>
    );
  }

  return (
    <>
      <details className="group rounded-lg border border-zinc-800 open:p-0 [&:not([open])]:border-0">
        <summary className="ml-auto w-fit cursor-pointer list-none rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium hover:bg-emerald-500 group-open:hidden">
          + Nueva cuenta
        </summary>
        <div className="p-4">
          <h2 className="mb-4 font-medium">Nueva cuenta</h2>
          <ActionForm action={createAccount} submitLabel="Crear cuenta" resetOnSuccess>
            <AccountFields firms={firms} plans={plans} />
          </ActionForm>
        </div>
      </details>
      <div className="-mx-4 flex flex-col gap-2 px-4 sm:mx-0 sm:px-0">
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] sm:flex-wrap">
          <Chip href={url({ firm: "" })} active={!firmFilter}>
            Todas las firms
          </Chip>
          {firms.map((f) => (
            <Chip key={f.id} href={url({ firm: f.id })} active={firmFilter === f.id}>
              {f.name}
            </Chip>
          ))}
        </div>
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] sm:flex-wrap">
          <Chip href={url({ stage: "" })} active={!stageFilter}>
            Challenge y fondeadas
          </Chip>
          {(Object.keys(STAGE_LABEL) as Stage[]).map((s) => (
            <Chip key={s} href={url({ stage: s })} active={stageFilter === s}>
              {STAGE_LABEL[s]}
            </Chip>
          ))}
          <span className="mx-1 shrink-0 border-l border-zinc-800" />
          {(Object.keys(STATUS_LABEL) as AccountStatus[]).map((s) => (
            <Chip key={s} href={url({ status: s })} active={statusFilter === s}>
              {STATUS_LABEL[s]}
            </Chip>
          ))}
          <Chip href={url({ status: "all" })} active={statusFilter === "all"}>
            Todos los estados
          </Chip>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-zinc-500">No hay cuentas con estos filtros.</p>
      ) : (
        <AccountsTable
          rows={firms.flatMap((f) =>
            filtered
              .filter((a) => planById.get(a.plan_id)?.firm_id === f.id)
              .map((a) => {
                const balance = accountBalance(a, pnl, withdrawn, adjusted);
                const out = withdrawn.get(a.id) ?? 0;
                return {
                  ...a,
                  firmName: f.name,
                  planName: planById.get(a.plan_id)?.name ?? "",
                  balance,
                  pnl: balance + out - a.starting_balance,
                  withdrawn: out,
                  payoutDays:
                    a.stage === "funded"
                      ? payoutDaysProgress(
                          fundedTrades.filter((t) => t.account_id === a.id),
                          rulesByPlan.get(a.plan_id),
                          lastPayout.get(a.id) ?? null,
                          balance,
                          a.starting_balance,
                        )
                      : null,
                };
              }),
          )}
        />
      )}

    </>
  );
}

export const metadata: Metadata = { title: "Cuentas" };

export default function CuentasPage({ searchParams }: PageProps<"/cuentas">) {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-6">
        <h1 className="text-2xl font-semibold">Cuentas</h1>
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <Accounts searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
