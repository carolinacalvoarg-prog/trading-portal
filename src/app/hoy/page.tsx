import { Suspense } from "react";
import Link from "next/link";
import { getProfile } from "@/lib/profile";
import { STAGE_LABEL, listAccounts, listFirms, listPlans } from "@/lib/propfirms";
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
  // Últimos 60 días alcanzan para mostrar "última vez operada".
  const { data, error } = await supabase
    .from("account_days")
    .select("account_id, day")
    .in(
      "account_id",
      active.map((a) => a.id),
    )
    .gte("day", addDays(today, -60))
    .lte("day", today)
    .order("day", { ascending: false });
  if (error) {
    return (
      <p className="text-red-400">
        No se pudieron leer las marcas del día (¿falta aplicar la migración 0007?).
      </p>
    );
  }

  const lastDay = new Map<string, string>();
  const doneToday = new Set<string>();
  for (const r of data ?? []) {
    if (r.day === today) doneToday.add(r.account_id);
    else if (!lastDay.has(r.account_id)) lastDay.set(r.account_id, r.day);
  }

  const planById = new Map(plans.map((p) => [p.id, p]));
  const firmById = new Map(firms.map((f) => [f.id, f]));
  const rows: TodayRow[] = active.map((a) => {
    const plan = planById.get(a.plan_id);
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
    };
  });

  return <TodayChecklist key={today} today={today} timeZone={profile.timezone} rows={rows} />;
}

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
