import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, DeleteButton, type FormState } from "@/components/action-form";
import { isUuid } from "@/lib/form";
import { listAccounts, listFirms, listPlans } from "@/lib/propfirms";
import { Nav } from "../../nav";
import { AccountFields } from "../account-fields";
import { Field, inputClass } from "@/components/fields";
import {
  accountBalance,
  listAdjustments,
  listPayouts,
  pnlByAccount,
  sumByAccount,
  type Payout,
} from "@/lib/journal";
import { formatUsd } from "@/lib/propfirms";
import {
  addAdjustment,
  addPayout,
  clearAccountTrades,
  deleteAccount,
  deletePayout,
  setBalance,
  updateAccount,
} from "../actions";

const dateLabel = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });

function Movements({
  title,
  items,
  action,
  submitLabel,
  amountLabel,
  notesLabel,
  tone,
  signed = false,
  help,
}: {
  title: string;
  items: Payout[];
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  submitLabel: string;
  amountLabel: string;
  notesLabel: string;
  tone: string;
  signed?: boolean;
  help: string;
}) {
  const fmt = (n: number) => (signed && n > 0 ? "+" : "") + formatUsd(n);
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-zinc-800 p-4">
      <h2 className="font-medium">{title}</h2>
      {items.length > 0 && (
        <ul className="divide-y divide-zinc-800 rounded-md border border-zinc-800 text-sm">
          {items.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 p-2">
              <span className="tabular-nums text-zinc-400">{dateLabel.format(new Date(`${p.paid_on}T12:00:00Z`))}</span>
              <span className={`font-medium tabular-nums ${tone}`}>{fmt(p.amount)}</span>
              {p.notes && <span className="text-zinc-500">{p.notes}</span>}
              <span className="ml-auto">
                <DeleteButton
                  action={deletePayout.bind(null, p.id)}
                  label="Borrar"
                  confirmText={`¿Borrar ${fmt(p.amount)} del ${p.paid_on}?`}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
      <ActionForm action={action} submitLabel={submitLabel} resetOnSuccess className="flex flex-wrap items-end gap-4">
        <Field label="Fecha">
          <input name="paid_on" type="date" required className={inputClass} />
        </Field>
        <Field label={amountLabel}>
          <input name="amount" inputMode="decimal" required className={inputClass} />
        </Field>
        <Field label={notesLabel}>
          <input name="notes" className={inputClass} />
        </Field>
      </ActionForm>
      <p className="text-xs text-zinc-500">{help}</p>
    </section>
  );
}

async function AccountEditor({ params }: { params: Promise<{ accountId: string }> }) {
  const { accountId } = await params;
  if (!isUuid(accountId)) notFound();
  const [firms, plans, accounts] = await Promise.all([listFirms(), listPlans(), listAccounts()]);
  const account = accounts.find((a) => a.id === accountId);
  if (!account) notFound();
  const plan = plans.find((p) => p.id === account.plan_id);
  const firm = firms.find((f) => f.id === plan?.firm_id);
  const [pnl, payouts, adjustments] = await Promise.all([
    pnlByAccount([account.id]),
    listPayouts([account.id]),
    listAdjustments([account.id]),
  ]);
  const withdrawn = sumByAccount(payouts);
  const adjusted = sumByAccount(adjustments);
  const balance = accountBalance(account, pnl, withdrawn, adjusted);
  const computed =
    account.starting_balance +
    (pnl.get(account.id) ?? 0) -
    (withdrawn.get(account.id) ?? 0) +
    (adjusted.get(account.id) ?? 0);

  return (
    <>
      <div>
        <Link href="/cuentas" className="text-sm text-zinc-500 hover:text-zinc-300">
          ← Cuentas
        </Link>
        <h1 className="text-2xl font-semibold">
          <span className="font-mono">{account.account_number}</span>
          {account.nickname && <span className="text-zinc-400"> · {account.nickname}</span>}
        </h1>
        {firm && plan && (
          <Link href={`/propfirms/${firm.id}/${plan.id}`} className="text-sm text-sky-400">
            Ver reglas de {firm.name} · {plan.name}
          </Link>
        )}
      </div>
      <ActionForm action={updateAccount.bind(null, account.id)}>
        <AccountFields firms={firms} plans={plans} account={account} />
      </ActionForm>
      <section className="flex flex-col gap-3 rounded-lg border border-zinc-800 p-4">
        <h2 className="font-medium">Saldo</h2>
        <p className="text-sm text-zinc-400">
          Calculado: {formatUsd(computed)} (inicial + P&L de los trades − retiros ± ajustes de la prop firm)
          {account.balance_adjustment !== 0 && <> · ajuste manual {formatUsd(account.balance_adjustment)}</>}.
          Si no coincide con la plataforma, poné el saldo real: la diferencia queda como ajuste y los trades
          nuevos se suman encima. Vacío vuelve al calculado.
        </p>
        <ActionForm action={setBalance.bind(null, account.id)} className="flex flex-wrap items-end gap-4">
          <Field label="Saldo actual (USD)">
            <input
              name="balance"
              inputMode="decimal"
              defaultValue={String(Math.round(balance * 100) / 100)}
              className={inputClass}
            />
          </Field>
        </ActionForm>
      </section>
      <Movements
        title="Retiros"
        items={payouts}
        action={addPayout.bind(null, account.id)}
        submitLabel="Agregar retiro"
        amountLabel="Monto (USD)"
        notesLabel="Nota (opcional)"
        tone="text-violet-400"
        help="Los retiros restan del saldo y aparecen en el journal en violeta. No cuentan en el P&L."
      />
      <Movements
        title="Ajustes de saldo"
        items={adjustments}
        action={addAdjustment.bind(null, account.id)}
        submitLabel="Agregar ajuste"
        amountLabel="Monto (USD, con − si resta)"
        notesLabel="Motivo"
        tone="text-amber-400"
        signed
        help="Para lo que la prop firm suma o quita al saldo fuera de tus trades, por ejemplo ganancia quitada por una violación. Se ve en el journal en ámbar y no cuenta en el P&L."
      />
      <div className="flex flex-col gap-3 border-t border-zinc-800 pt-4">
        <p className="text-sm text-zinc-400">
          Borrar operaciones vacía el journal de esta cuenta (órdenes y trades) y deja la cuenta. Sirve para
          reimportar desde cero.
        </p>
        <DeleteButton
          action={clearAccountTrades.bind(null, account.id)}
          label="Borrar operaciones"
          confirmText={`¿Borrar todas las operaciones de ${account.account_number}? La cuenta queda, el journal de esta cuenta se vacía.`}
          doneText="Operaciones borradas."
        />
        <DeleteButton
          action={deleteAccount.bind(null, account.id)}
          label="Borrar cuenta"
          confirmText={`¿Borrar la cuenta ${account.account_number}?`}
        />
      </div>
    </>
  );
}

export async function generateMetadata({ params }: PageProps<"/cuentas/[accountId]">): Promise<Metadata> {
  const { accountId } = await params;
  const account = (await listAccounts()).find((a) => a.id === accountId);
  return { title: account ? (account.nickname ?? account.account_number) : "Cuenta" };
}

export default function AccountPage({ params }: PageProps<"/cuentas/[accountId]">) {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <AccountEditor params={params} />
        </Suspense>
      </main>
    </>
  );
}
