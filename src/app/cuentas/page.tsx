import { Suspense } from "react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Badge } from "@/components/fields";
import {
  STAGE_LABEL,
  STATUS_LABEL,
  formatUsd,
  listAccounts,
  listFirms,
  listPlans,
  type AccountStatus,
  type Stage,
} from "@/lib/propfirms";
import { accountBalance, pnlByAccount } from "@/lib/journal";
import { Nav } from "../nav";
import { AccountFields } from "./account-fields";
import { createAccount } from "./actions";

type Search = { [key: string]: string | string[] | undefined };

const STATUS_TONE: Record<AccountStatus, "emerald" | "sky" | "red" | "zinc"> = {
  active: "emerald",
  passed: "sky",
  failed: "red",
  closed: "zinc",
};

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
      className={`rounded-full border px-3 py-1 text-xs ${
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

  const pnl = await pnlByAccount(filtered.map((a) => a.id));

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
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <Chip href={url({ firm: "" })} active={!firmFilter}>
            Todas las firms
          </Chip>
          {firms.map((f) => (
            <Chip key={f.id} href={url({ firm: f.id })} active={firmFilter === f.id}>
              {f.name}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Chip href={url({ stage: "" })} active={!stageFilter}>
            Challenge y fondeadas
          </Chip>
          {(Object.keys(STAGE_LABEL) as Stage[]).map((s) => (
            <Chip key={s} href={url({ stage: s })} active={stageFilter === s}>
              {STAGE_LABEL[s]}
            </Chip>
          ))}
          <span className="mx-1 border-l border-zinc-800" />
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
        firms
          .filter((f) => filtered.some((a) => planById.get(a.plan_id)?.firm_id === f.id))
          .map((f) => (
            <section key={f.id} className="flex flex-col gap-2">
              <h2 className="font-medium">{f.name}</h2>
              <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800">
                {filtered
                  .filter((a) => planById.get(a.plan_id)?.firm_id === f.id)
                  .map((a) => (
                    <li key={a.id}>
                      <Link
                        href={`/cuentas/${a.id}`}
                        className="flex flex-wrap items-center gap-3 p-3 hover:bg-zinc-900"
                      >
                        <span className="font-mono text-sm">{a.account_number}</span>
                        {a.nickname && <span className="text-sm text-zinc-400">{a.nickname}</span>}
                        <span className="text-sm text-zinc-500">
                          {planById.get(a.plan_id)?.name} · {formatUsd(a.starting_balance)}
                        </span>
                        <span className="text-sm">
                          <span className="text-zinc-500">Saldo </span>
                          <span
                            className={
                              accountBalance(a, pnl) >= a.starting_balance ? "text-emerald-400" : "text-red-400"
                            }
                          >
                            {formatUsd(accountBalance(a, pnl))}
                          </span>
                        </span>
                        <span className="ml-auto flex gap-2">
                          <Badge tone={a.stage === "funded" ? "amber" : "zinc"}>
                            {STAGE_LABEL[a.stage]}
                          </Badge>
                          <Badge tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge>
                        </span>
                      </Link>
                    </li>
                  ))}
              </ul>
            </section>
          ))
      )}

      <details className="group rounded-lg border border-zinc-800">
        <summary className="w-fit cursor-pointer list-none rounded-md m-4 bg-emerald-600 px-4 py-2 text-sm font-medium hover:bg-emerald-500 group-open:hidden">
          + Nueva cuenta
        </summary>
        <div className="p-4">
          <h2 className="mb-4 font-medium">Nueva cuenta</h2>
          <ActionForm action={createAccount} submitLabel="Crear cuenta" resetOnSuccess>
            <AccountFields firms={firms} plans={plans} />
          </ActionForm>
        </div>
      </details>
    </>
  );
}

export default function CuentasPage({ searchParams }: PageProps<"/cuentas">) {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-6">
        <h1 className="text-2xl font-semibold">Cuentas</h1>
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <Accounts searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
