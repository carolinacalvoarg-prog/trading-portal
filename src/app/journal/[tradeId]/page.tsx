import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Field, inputClass } from "@/components/fields";
import { isUuid } from "@/lib/form";
import { getTrade, sessionDate } from "@/lib/journal";
import { getProfile } from "@/lib/profile";
import { formatUsd, listAccounts } from "@/lib/propfirms";
import { Nav } from "../../nav";
import { saveTradeNotes } from "../actions";
import { WallMark } from "./wall-mark";

async function TradeDetail({ params }: { params: Promise<{ tradeId: string }> }) {
  const { tradeId } = await params;
  if (!isUuid(tradeId)) notFound();
  const [trade, accounts, { profile }] = await Promise.all([getTrade(tradeId), listAccounts(), getProfile()]);
  if (!trade) notFound();
  const account = accounts.find((a) => a.id === trade.account_id);
  const dt = new Intl.DateTimeFormat("es-AR", {
    timeZone: profile.timezone,
    dateStyle: "short",
    timeStyle: "medium",
  });
  const pnl = Number(trade.pnl);

  const rows: [string, string][] = [
    ["Cuenta", account?.nickname ?? account?.account_number ?? "—"],
    ["Sesión", sessionDate(trade.closed_at)],
    ["Contrato", trade.contract],
    ["Lado", trade.direction === "long" ? "Long" : "Short"],
    ["Contratos (máx.)", String(trade.qty)],
    ["Entrada promedio", Number(trade.entry_price).toFixed(2)],
    ["Salida promedio", Number(trade.exit_price).toFixed(2)],
    ["Puntos por contrato", Number(trade.points).toFixed(2)],
    ["Apertura", dt.format(new Date(trade.opened_at))],
    ["Cierre", dt.format(new Date(trade.closed_at))],
    ["Ejecuciones", String(trade.fills_count)],
  ];

  return (
    <>
      <div>
        <Link href="/journal" className="text-sm text-zinc-500 hover:text-zinc-300">
          ← Journal
        </Link>
        <h1 className="text-2xl font-semibold">
          {trade.contract}{" "}
          <span className={pnl >= 0 ? "text-emerald-400" : "text-red-400"}>{formatUsd(pnl)}</span>
        </h1>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-lg border border-zinc-800 p-4 text-sm sm:grid-cols-3">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-zinc-500">{k}</dt>
            <dd className="tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <WallMark
        tradeId={trade.id}
        initial={{ context: trade.wall_context, reacted: trade.wall_reacted }}
      />
      <ActionForm action={saveTradeNotes.bind(null, trade.id)}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Setup">
            <input name="setup" defaultValue={trade.setup ?? ""} className={inputClass} placeholder="Ej. ruptura de rango" />
          </Field>
          <Field label="Calificación (1 a 5)">
            <select name="rating" defaultValue={trade.rating ?? ""} className={inputClass}>
              <option value="">—</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Notas">
          <textarea
            name="notes"
            rows={6}
            defaultValue={trade.notes ?? ""}
            className={inputClass}
            placeholder="Qué viste, por qué entraste, qué harías distinto…"
          />
        </Field>
      </ActionForm>
    </>
  );
}

export async function generateMetadata({ params }: PageProps<"/journal/[tradeId]">): Promise<Metadata> {
  const { tradeId } = await params;
  const trade = isUuid(tradeId) ? await getTrade(tradeId) : null;
  return { title: trade ? `${trade.contract} ${sessionDate(trade.closed_at)}` : "Trade" };
}

export default function TradePage({ params }: PageProps<"/journal/[tradeId]">) {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <TradeDetail params={params} />
        </Suspense>
      </main>
    </>
  );
}
