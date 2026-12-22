import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { getProfile } from "@/lib/profile";
import {
  STAGE_LABEL,
  listAccounts,
  listFirms,
  listPlans,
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
import { TodayChecklist, type TodayRow } from "./checklist";

/** Fecha YYYY-MM-DD de "ahora" en la zona horaria dada. */
function todayIn(timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}

function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

async function Today() {
  const [{ profile }, firms, plans, accounts] = await Promise.all([
    getProfile(),
    listFirms(),
    listPlans(),
    listAccounts(),
  ]);
  const active = accounts.filter((a) => a.status === "active");
  if (active.length === 0) {
    return (
      <p className="text-zinc-500">
        No tenés cuentas activas. Cargalas en{" "}
        <Link href="/cuentas" className="text-sky-400">
          Cuentas
        </Link>
        .
      </p>
    );
  }

  const today = todayIn(profile.timezone);
  const { supabase } = await getUser();
  const ids = active.map((a) => a.id);
  const funded = active.filter((a) => a.stage === "funded");
  // Mismo cálculo de saldo y días para el retiro que en Cuentas.
  const [pnl, payouts, adjustments, fundedTrades, { data: fundedRules }, { data, error }] =
    await Promise.all([
      pnlByAccount(ids),
      listPayouts(ids),
      listAdjustments(ids),
      listTrades(funded.map((a) => a.id)),
      supabase
        .from("plan_rules")
        .select(
          "plan_id, min_trading_days, min_profitable_days, min_day_profit, payout_buffer",
        )
        .eq("stage", "funded")
        .in("plan_id", [...new Set(funded.map((a) => a.plan_id))]),
      // Últimos 60 días alcanzan para mostrar "última vez operada".
      supabase
        .from("account_days")
        .select("account_id, day")
        .in(
          "account_id",
          active.map((a) => a.id),
        )
        .gte("day", addDays(today, -60))
        .lte("day", today)
        .order("day", { ascending: false }),
    ]);
  if (error) {
    return (
      <p className="text-red-400">
        No se pudieron leer las marcas del día (¿falta aplicar la migración
        0007?).
      </p>
    );
  }

  const lastDay = new Map<string, string>();
  const doneToday = new Set<string>();
  for (const r of data ?? []) {
    if (r.day === today) doneToday.add(r.account_id);
    else if (!lastDay.has(r.account_id)) lastDay.set(r.account_id, r.day);
  }

  const withdrawn = sumByAccount(payouts);
  const adjusted = sumByAccount(adjustments);
  const rulesByPlan = new Map(
    ((fundedRules ?? []) as (PayoutRules & { plan_id: string })[]).map((r) => [
      r.plan_id,
      r,
    ]),
  );
  // listPayouts viene ordenado del más reciente al más viejo.
  const lastPayout = new Map<string, string>();
  for (const p of payouts)
    if (!lastPayout.has(p.account_id)) lastPayout.set(p.account_id, p.paid_on);

  const planById = new Map(plans.map((p) => [p.id, p]));
  const firmById = new Map(firms.map((f) => [f.id, f]));
  const rows: TodayRow[] = active.map((a) => {
    const plan = planById.get(a.plan_id);
    const balance = accountBalance(a, pnl, withdrawn, adjusted);
    return {
      id: a.id,
      name: a.nickname || a.account_number,
      accountNumber: a.account_number,
      firmName: (plan && firmById.get(plan.firm_id)?.name) ?? "",
      planName: plan?.name ?? "",
      funded: a.stage === "funded",
      stageLabel: STAGE_LABEL[a.stage],
      done: doneToday.has(a.id),
      lastDay: lastDay.get(a.id) ?? null,
      balance,
      startingBalance: a.starting_balance,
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
  });

  return (
    <TodayChecklist
      key={today}
      today={today}
      timeZone={profile.timezone}
      rows={rows}
    />
  );
}

export const metadata: Metadata = { title: "Hoy" };

export default function HoyPage() {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <Today />
        </Suspense>
      </main>
    </>
  );
}
