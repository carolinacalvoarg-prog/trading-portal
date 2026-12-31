import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { Badge, inputClass } from "@/components/fields";
import { listAdjustments, listPayouts, listTrades, sessionDate, summarize, type Payout, type TradeRow } from "@/lib/journal";
import { getProfile } from "@/lib/profile";
import {
  STAGE_LABEL,
  formatUsd,
  listAccounts,
  listFirms,
  listPlans,
  type Stage,
} from "@/lib/propfirms";
import { WALL_CONTEXTS, wallStats } from "@/lib/wall-stats";
import { Nav } from "../nav";
import { JournalCalendar } from "./calendar";

type Search = { [key: string]: string | string[] | undefined };

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

function Pnl({ value }: { value: number }) {
  const tone = value > 0 ? "text-emerald-400" : value < 0 ? "text-red-400" : "text-zinc-400";
  return <span className={`tabular-nums ${tone}`}>{formatUsd(value)}</span>;
}

function Stat({ label, wide = false, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={`rounded-lg border border-zinc-800 p-3 ${wide ? "col-span-2 sm:col-span-1" : ""}`}>
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="text-lg font-medium">{children}</p>
    </div>
  );
}

const WALL_LABEL = Object.fromEntries(WALL_CONTEXTS.map((c) => [c.value, c.label]));

/** Resultados según hubiera o no un muro o suelo cerca. Aparece con el primer trade marcado. */
function WallComparison({ trades }: { trades: TradeRow[] }) {
  const stats = wallStats(trades);
  const marked = stats.reduce((n, s) => n + s.count, 0);
  if (marked === 0) return null;
  return (
    <section className="flex flex-col gap-2 rounded-lg border border-zinc-800 p-3">
      <h2 className="text-sm font-medium">Muros y suelos</h2>
      <table className="w-full text-sm tabular-nums">
        <thead className="text-xs text-zinc-500">
          <tr>
            <th scope="col" className="py-1 text-left font-medium">Nivel cerca</th>
            <th scope="col" className="py-1 text-right font-medium">Trades</th>
            <th scope="col" className="py-1 text-right font-medium">Ganados</th>
            <th scope="col" className="py-1 text-right font-medium">Pts prom.</th>
            <th scope="col" className="py-1 text-right font-medium">Reaccionó</th>
          </tr>
        </thead>
        <tbody>
          {stats.map((s) => (
            <tr key={s.value} className="border-t border-zinc-800">
              <th scope="row" className="py-1.5 text-left font-normal">{s.label}</th>
              <td className="py-1.5 text-right">{s.count}</td>
              <td className="py-1.5 text-right">
                {s.winRate == null ? "—" : `${Math.round(s.winRate * 100)}%`}
              </td>
              <td className="py-1.5 text-right">{s.avgPoints == null ? "—" : s.avgPoints.toFixed(2)}</td>
              <td className="py-1.5 text-right">{s.answered ? `${s.reacted} de ${s.answered}` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-zinc-500">
        Marcaste {marked} de {trades.length} trades. Con menos de 20 o 30, tomalo solo como una pista.
      </p>
    </section>
  );
}

async function Journal({ searchParams }: { searchParams: Promise<Search> }) {
  const [params, firms, plans, accounts, { profile }] = await Promise.all([
    searchParams,
    listFirms(),
    listPlans(),
    listAccounts(),
    getProfile(),
  ]);

  const firm = str(params.firm);
  const stage = str(params.stage);
  const account = str(params.account);
  const from = isDate(str(params.from)) ? str(params.from) : "";
  const to = isDate(str(params.to)) ? str(params.to) : "";
  const view = str(params.view) === "cal" ? "cal" : "list";

  const planById = new Map(plans.map((p) => [p.id, p]));
  const firmById = new Map(firms.map((f) => [f.id, f]));
  const visibleAccounts = accounts.filter(
    (a) =>
      (!firm || planById.get(a.plan_id)?.firm_id === firm) &&
      (!stage || a.stage === stage) &&
      (!account || a.id === account),
  );

  if (accounts.length === 0) {
    return (
      <p className="text-zinc-500">
        Primero cargá tus{" "}
        <Link href="/cuentas" className="text-sky-400">
          cuentas
        </Link>{" "}
        con el mismo número que en Tradovate, y después importá el CSV.
      </p>
    );
  }

  const visibleIds = visibleAccounts.map((a) => a.id);
  const inRange = (d: string) => (!from || d >= from) && (!to || d <= to);
  const [tradesRaw, payoutsRaw, adjustmentsRaw] = await Promise.all([
    listTrades(visibleIds),
    listPayouts(visibleIds),
    listAdjustments(visibleIds),
  ]);
  const allTrades = tradesRaw.filter((t) => inRange(sessionDate(t.closed_at)));
  // Retiros y ajustes de la prop firm: informativos, no suman al P&L.
  const allPayouts = [...payoutsRaw, ...adjustmentsRaw].filter((p) => inRange(p.paid_on));

  // Mes del calendario: el pedido, o el del último trade, o el actual.
  const monthParam = str(params.month);
  const month = /^\d{4}-\d{2}$/.test(monthParam)
    ? monthParam
    : allTrades[0]
      ? sessionDate(allTrades[0].closed_at).slice(0, 7)
      : sessionDate(new Date().toISOString()).slice(0, 7);
  const trades =
    view === "cal" ? allTrades.filter((t) => sessionDate(t.closed_at).startsWith(month)) : allTrades;
  const payouts = view === "cal" ? allPayouts.filter((p) => p.paid_on.startsWith(month)) : allPayouts;

  const current = { firm, stage, account, from, to, view: view === "cal" ? "cal" : "", month: view === "cal" ? month : "" };
  const hrefFor = (over: Record<string, string>) => {
    const q = new URLSearchParams(Object.entries({ ...current, ...over }).filter(([, v]) => v));
    return q.size ? `/journal?${q}` : "/journal";
  };
  const tab = (active: boolean) =>
    `rounded-md px-4 py-1.5 text-sm ${active ? "bg-zinc-800 text-zinc-100" : "text-zinc-400 hover:text-zinc-100"}`;
  const s = summarize(trades);
  const accountById = new Map(accounts.map((a) => [a.id, a]));

  const byDay = new Map<string, TradeRow[]>();
  for (const t of trades) {
    const d = sessionDate(t.closed_at);
    byDay.set(d, [...(byDay.get(d) ?? []), t]);
  }
  const payoutsByDay = new Map<string, Payout[]>();
  for (const p of payouts) payoutsByDay.set(p.paid_on, [...(payoutsByDay.get(p.paid_on) ?? []), p]);
  const days = [...new Set([...byDay.keys(), ...payoutsByDay.keys()])].sort().reverse();

  const time = new Intl.DateTimeFormat("es-AR", {
    timeZone: profile.timezone,
    hour: "2-digit",
    minute: "2-digit",
  });
  const dayLabel = (d: string) =>
    new Intl.DateTimeFormat("es-AR", {
      timeZone: "UTC",
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(new Date(`${d}T00:00:00Z`));

  return (
    <>
      <div className="flex w-fit gap-1 rounded-lg border border-zinc-800 p-1">
        <Link href={hrefFor({ view: "", month: "" })} className={tab(view === "list")}>
          Lista
        </Link>
        <Link href={hrefFor({ view: "cal" })} className={tab(view === "cal")}>
          Calendario
        </Link>
      </div>
      <AutoSubmitForm
        key={[firm, stage, account, from, to].join("|")}
        className="grid grid-cols-2 items-end gap-3 text-sm sm:flex sm:flex-wrap [&_input]:w-full [&_select]:w-full sm:[&_input]:w-auto sm:[&_select]:w-auto"
      >
        {view === "cal" && <input type="hidden" name="view" value="cal" />}
        <label className="flex flex-col gap-1">
          Prop firm
          <select name="firm" defaultValue={firm} className={inputClass}>
            <option value="">Todas</option>
            {firms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Etapa
          <select name="stage" defaultValue={stage} className={inputClass}>
            <option value="">Todas</option>
            {(Object.keys(STAGE_LABEL) as Stage[]).map((k) => (
              <option key={k} value={k}>
                {STAGE_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="col-span-2 flex flex-col gap-1">
          Cuenta
          <select name="account" defaultValue={account} className={inputClass}>
            <option value="">Todas</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {firmById.get(planById.get(a.plan_id)?.firm_id ?? "")?.name} · {a.nickname ?? a.account_number}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Desde
          <input type="date" name="from" defaultValue={from} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1">
          Hasta
          <input type="date" name="to" defaultValue={to} className={inputClass} />
        </label>
        <Link href={view === "cal" ? "/journal?view=cal" : "/journal"} className="col-span-2 py-2 text-zinc-500 hover:text-zinc-300">
          Limpiar
        </Link>
      </AutoSubmitForm>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat label="P&L bruto" wide>
          <Pnl value={s.pnl} />
        </Stat>
        <Stat label="Trades">{s.count}</Stat>
        <Stat label="Días operados">{s.days}</Stat>
        <Stat label="% ganadores">{s.winRate == null ? "—" : `${Math.round(s.winRate * 100)}%`}</Stat>
        <Stat label="Profit factor">{s.profitFactor == null ? "—" : s.profitFactor.toFixed(2)}</Stat>
      </div>

      <WallComparison trades={trades} />

      {view === "cal" ? (
        <JournalCalendar trades={trades} payouts={payouts} month={month} hrefFor={hrefFor} />
      ) : days.length === 0 ? (
        <p className="text-sm text-zinc-500">No hay trades con estos filtros.</p>
      ) : (
        days.map((day) => {
          const ts = byDay.get(day) ?? [];
          return (
          <section key={day} className="flex flex-col gap-2">
            <h2 className="flex justify-between font-medium capitalize">
              <span>{dayLabel(day)}</span>
              {ts.length > 0 && <Pnl value={ts.reduce((a, t) => a + t.pnl, 0)} />}
            </h2>
            {(payoutsByDay.get(day) ?? []).map((p) => {
              const a = accountById.get(p.account_id);
              const payout = p.kind === "payout";
              return (
                <Link
                  key={p.id}
                  href={`/cuentas/${p.account_id}`}
                  className={`flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 text-sm ${
                    payout
                      ? "border-violet-800 bg-violet-950/40 hover:bg-violet-950/70"
                      : "border-amber-800 bg-amber-950/40 hover:bg-amber-950/70"
                  }`}
                >
                  <span className={`font-medium ${payout ? "text-violet-300" : "text-amber-300"}`}>
                    {payout ? "Retiro" : "Ajuste de saldo"}
                  </span>
                  <span className="text-zinc-400">{a?.nickname ?? a?.account_number}</span>
                  {p.notes && <span className="text-zinc-500">{p.notes}</span>}
                  <span className={`ml-auto font-medium tabular-nums ${payout ? "text-violet-300" : "text-amber-300"}`}>
                    {!payout && p.amount > 0 ? "+" : ""}
                    {formatUsd(p.amount)}
                  </span>
                </Link>
              );
            })}
            {ts.length > 0 && (
            <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800 sm:hidden">
              {ts.map((t) => {
                const a = accountById.get(t.account_id);
                return (
                  <li key={t.id}>
                    <Link href={`/journal/${t.id}`} className="flex items-center gap-3 px-3 py-2 text-sm active:bg-zinc-900">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="flex items-center gap-2">
                          <Badge tone={t.direction === "long" ? "emerald" : "red"}>
                            {t.direction === "long" ? "L" : "S"}
                          </Badge>
                          <span className="font-medium">
                            {t.qty} {t.contract}
                          </span>
                          <span className="tabular-nums text-zinc-500">{time.format(new Date(t.opened_at))}</span>
                        </span>
                        <span className="truncate text-xs text-zinc-500">
                          {a?.nickname ?? a?.account_number}
                          {t.wall_context ? ` · Muro: ${WALL_LABEL[t.wall_context].toLowerCase()}` : ""}
                          {t.setup ? ` · ${t.setup}` : ""}
                        </span>
                      </span>
                      <span className="flex flex-col items-end">
                        <Pnl value={t.pnl} />
                        <span className="text-xs tabular-nums text-zinc-500">{t.points.toFixed(2)} pts</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            )}
            {ts.length > 0 && (
            <div className="hidden overflow-x-auto rounded-lg border border-zinc-800 sm:block">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-zinc-500">
                  <tr>
                    <th className="p-2">Hora</th>
                    <th className="p-2">Cuenta</th>
                    <th className="p-2">Contrato</th>
                    <th className="p-2">Lado</th>
                    <th className="p-2 text-right">Cant.</th>
                    <th className="p-2 text-right">Entrada</th>
                    <th className="p-2 text-right">Salida</th>
                    <th className="p-2 text-right">Puntos</th>
                    <th className="p-2 text-right">P&L</th>
                    <th className="p-2">Muro</th>
                    <th className="p-2">Setup</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {ts.map((t) => {
                    const a = accountById.get(t.account_id);
                    return (
                      <tr key={t.id} className="hover:bg-zinc-900">
                        <td className="p-2 tabular-nums">
                          <Link href={`/journal/${t.id}`} className="hover:underline">
                            {time.format(new Date(t.opened_at))}–{time.format(new Date(t.closed_at))}
                          </Link>
                        </td>
                        <td className="p-2 text-zinc-400">{a?.nickname ?? a?.account_number}</td>
                        <td className="p-2">{t.contract}</td>
                        <td className="p-2">
                          <Badge tone={t.direction === "long" ? "emerald" : "red"}>
                            {t.direction === "long" ? "Long" : "Short"}
                          </Badge>
                        </td>
                        <td className="p-2 text-right tabular-nums">{t.qty}</td>
                        <td className="p-2 text-right tabular-nums">{Number(t.entry_price).toFixed(2)}</td>
                        <td className="p-2 text-right tabular-nums">{Number(t.exit_price).toFixed(2)}</td>
                        <td className="p-2 text-right tabular-nums">{t.points.toFixed(2)}</td>
                        <td className="p-2 text-right">
                          <Pnl value={t.pnl} />
                        </td>
                        <td className="p-2 text-zinc-400">
                          <Link href={`/journal/${t.id}`} className="hover:underline">
                            {t.wall_context ? WALL_LABEL[t.wall_context] : "Marcar"}
                          </Link>
                        </td>
                        <td className="p-2 text-zinc-400">
                          <Link href={`/journal/${t.id}`} className="hover:underline">
                            {t.setup ?? (t.notes ? "Ver nota" : "Agregar")}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
          </section>
          );
        })
      )}
    </>
  );
}

export const metadata: Metadata = { title: "Journal" };

export default function JournalPage({ searchParams }: PageProps<"/journal">) {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Journal</h1>
            <p className="text-sm text-zinc-500">
              Días agrupados por sesión de CME (arranca 18:00 Nueva York). P&L sin comisiones.
            </p>
          </div>
          <Link
            href="/journal/importar"
            className="shrink-0 rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium hover:bg-emerald-500"
          >
            Importar
            <span className="hidden sm:inline"> CSV</span>
          </Link>
        </div>
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <Journal searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
