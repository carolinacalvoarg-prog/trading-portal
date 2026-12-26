import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, DeleteButton } from "@/components/action-form";
import { Field, inputClass } from "@/components/fields";
import { isUuid } from "@/lib/form";
import { formatUsd } from "@/lib/propfirms";
import { ENTRY_LABEL, type EntryResult } from "@/lib/simulator";
import { listSimAccounts, todayForUser } from "@/lib/simulator-data";
import { Nav } from "../../../nav";
import { addSimPayout, deleteEntry, deleteSimAccount, updateEntry } from "../../actions";
import { AccountProgress, StatusBadge } from "../account-status";

const dateLabel = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });

const EVENT = {
  passed: { text: "Pasó a fondeada", tone: "text-emerald-400" },
  failed: { text: "Tocó el drawdown: cuenta perdida", tone: "text-red-400" },
  blocked: { text: "Pérdida diaria: bloqueada hasta el día siguiente", tone: "text-amber-400" },
};

function Entry({ e }: { e: EntryResult }) {
  const payout = e.kind === "payout";
  const signed = payout ? -e.amount : e.amount;
  const tone = e.ignored
    ? "text-zinc-500 line-through"
    : payout
      ? "text-violet-400"
      : signed > 0
        ? "text-emerald-400"
        : signed < 0
          ? "text-red-400"
          : "text-zinc-400";
  return (
    <li>
      <details>
        <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 p-3 hover:bg-zinc-900">
          <span className="w-24 tabular-nums text-zinc-400">{dateLabel.format(new Date(`${e.day}T12:00:00Z`))}</span>
          <span className="w-12 font-medium">{ENTRY_LABEL[e.kind]}</span>
          <span className={`tabular-nums ${tone}`}>
            {signed > 0 ? "+" : ""}
            {formatUsd(signed)}
          </span>
          <span className="ml-auto tabular-nums text-zinc-500">
            {e.ignored ? "No cuenta" : formatUsd(e.balance)}
          </span>
          {e.event && <span className={`w-full text-xs ${EVENT[e.event].tone}`}>{EVENT[e.event].text}</span>}
          {e.ignored && <span className="w-full text-xs text-amber-400">{e.ignored}</span>}
        </summary>
        <div className="flex flex-col gap-4 border-t border-zinc-800 p-3">
          <ActionForm action={updateEntry.bind(null, e.id)}>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Fecha">
                <input name="day" type="date" required defaultValue={e.day} className={inputClass} />
              </Field>
              {!payout && (
                <Field label="Resultado">
                  <select name="kind" defaultValue={e.kind} className={inputClass}>
                    <option value="tp">TP</option>
                    <option value="sl">SL</option>
                    <option value="be">BE</option>
                  </select>
                </Field>
              )}
              <Field label="Monto (USD)">
                <input
                  name="amount"
                  defaultValue={String(e.kind === "sl" ? -e.amount : e.amount)}
                  className={inputClass}
                />
              </Field>
            </div>
          </ActionForm>
          <DeleteButton
            action={deleteEntry.bind(null, e.id)}
            confirmText={`¿Borrar ${ENTRY_LABEL[e.kind]} de ${formatUsd(e.amount)}? Se recalcula la cuenta.`}
          />
        </div>
      </details>
    </li>
  );
}

async function AccountView({ params }: { params: Promise<{ simId: string; accountId: string }> }) {
  const { simId, accountId } = await params;
  if (!isUuid(simId) || !isUuid(accountId)) notFound();
  const [accounts, today] = await Promise.all([listSimAccounts(simId), todayForUser()]);
  const account = accounts.find((a) => a.id === accountId);
  if (!account) notFound();
  const { state, rules } = account;
  const notes = rules[state.stage]?.notes;
  const split = rules.funded?.profit_split_pct;

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link href={`/simulador/${simId}`} className="text-sm text-zinc-500 hover:text-zinc-300">
          ← Volver a la simulación
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{account.label}</h1>
          <StatusBadge state={state} today={today} />
        </div>
        <Link href={`/propfirms/${account.firmId}/${account.plan_id}`} className="text-sm text-sky-400">
          Ver reglas de {account.firmName} · {account.planName}
        </Link>
      </div>
      <section className="flex flex-col gap-3 rounded-lg border border-zinc-800 p-4">
        <AccountProgress state={state} />
        {notes && <p className="text-xs text-zinc-500">Notas del plan: {notes}</p>}
      </section>

      {state.payout && (
        <section className="flex flex-col gap-3 rounded-lg border border-zinc-800 p-4">
          <h2 className="font-medium">Retirar</h2>
          <ActionForm
            action={addSimPayout.bind(null, account.id)}
            submitLabel="Agregar retiro"
            resetOnSuccess
            className="flex flex-wrap items-end gap-4"
          >
            <Field label="Fecha">
              <input name="day" type="date" required defaultValue={today} className={inputClass} />
            </Field>
            <Field label="Monto (USD)">
              <input name="amount" inputMode="decimal" required className={inputClass} />
            </Field>
          </ActionForm>
          <p className="text-xs text-zinc-500">
            {split != null
              ? `Te queda el ${Number(split)}% de cada retiro.`
              : "El plan no tiene profit split cargado: se cuenta el 100% para vos."}{" "}
            Solo se controlan las reglas cargadas como número; las que están en las notas (por ejemplo, hasta el
            50% de la ganancia) las tenés que respetar vos.
          </p>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Movimientos</h2>
        {state.entries.length === 0 ? (
          <p className="text-sm text-zinc-500">Todavía no cargaste operaciones en esta cuenta.</p>
        ) : (
          <>
            <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800 text-sm">
              {[...state.entries].reverse().map((e) => (
                <Entry key={`${e.id}-${e.day}-${e.kind}-${e.amount}`} e={e} />
              ))}
            </ul>
            <p className="text-xs text-zinc-500">Tocá un movimiento para corregirlo o borrarlo.</p>
          </>
        )}
      </section>
      <div className="border-t border-zinc-800 pt-4">
        <DeleteButton
          action={deleteSimAccount.bind(null, account.id, simId)}
          label="Borrar cuenta"
          confirmText={`¿Borrar ${account.label} de la simulación, con sus operaciones y su costo?`}
        />
      </div>
    </>
  );
}

export const metadata: Metadata = { title: "Cuenta simulada" };

export default function SimAccountPage({ params }: PageProps<"/simulador/[simId]/[accountId]">) {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <AccountView params={params} />
        </Suspense>
      </main>
    </>
  );
}
