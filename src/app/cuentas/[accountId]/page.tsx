import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, DeleteButton } from "@/components/action-form";
import { isUuid } from "@/lib/form";
import { listAccounts, listFirms, listPlans } from "@/lib/propfirms";
import { Nav } from "../../nav";
import { AccountFields } from "../account-fields";
import { Field, inputClass } from "@/components/fields";
import { accountBalance, pnlByAccount } from "@/lib/journal";
import { formatUsd } from "@/lib/propfirms";
import { clearAccountTrades, deleteAccount, setBalance, updateAccount } from "../actions";

async function AccountEditor({ params }: { params: Promise<{ accountId: string }> }) {
  const { accountId } = await params;
  if (!isUuid(accountId)) notFound();
  const [firms, plans, accounts] = await Promise.all([listFirms(), listPlans(), listAccounts()]);
  const account = accounts.find((a) => a.id === accountId);
  if (!account) notFound();
  const plan = plans.find((p) => p.id === account.plan_id);
  const firm = firms.find((f) => f.id === plan?.firm_id);
  const pnl = await pnlByAccount([account.id]);
  const balance = accountBalance(account, pnl);
  const computed = account.starting_balance + (pnl.get(account.id) ?? 0);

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
          Calculado: {formatUsd(computed)} (inicial + P&L de los trades)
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

export default function AccountPage({ params }: PageProps<"/cuentas/[accountId]">) {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6">
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <AccountEditor params={params} />
        </Suspense>
      </main>
    </>
  );
}
