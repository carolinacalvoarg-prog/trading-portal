import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, DeleteButton } from "@/components/action-form";
import { Field, inputClass } from "@/components/fields";
import { isUuid } from "@/lib/form";
import { formatUsd, getFirm, listPlans } from "@/lib/propfirms";
import { Nav } from "../../nav";
import { createPlan, deleteFirm, updateFirm } from "../actions";

async function Firm({ params }: { params: Promise<{ firmId: string }> }) {
  const { firmId } = await params;
  if (!isUuid(firmId)) notFound();
  const [firm, plans] = await Promise.all([getFirm(firmId), listPlans(firmId)]);
  if (!firm) notFound();

  return (
    <>
      <div>
        <Link href="/propfirms" className="text-sm text-zinc-500 hover:text-zinc-300">
          ← Prop firms
        </Link>
        <h1 className="text-2xl font-semibold">{firm.name}</h1>
        {firm.website && (
          <a href={firm.website} target="_blank" rel="noreferrer" className="text-sm text-sky-400">
            {firm.website}
          </a>
        )}
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Planes</h2>
        {plans.length === 0 ? (
          <p className="text-sm text-zinc-500">
            Sin planes todavía. Creá uno (ej. &quot;50K&quot;) y después cargale las reglas.
          </p>
        ) : (
          <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800">
            {plans.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/propfirms/${firm.id}/${p.id}`}
                  className="flex justify-between p-3 hover:bg-zinc-900"
                >
                  <span>{p.name}</span>
                  <span className="text-sm text-zinc-500">{formatUsd(p.account_size)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-zinc-800 p-4">
        <h2 className="mb-4 font-medium">Nuevo plan</h2>
        <ActionForm
          action={createPlan.bind(null, firm.id)}
          submitLabel="Crear y cargar reglas"
          className="grid gap-4 sm:grid-cols-3"
        >
          <Field label="Nombre">
            <input name="name" required className={inputClass} placeholder="Rapid 50K" />
          </Field>
          <Field label="Tamaño de cuenta (USD)">
            <input name="account_size" required inputMode="decimal" className={inputClass} placeholder="50000" />
          </Field>
          <Field label="Precio (opcional)">
            <input name="price" inputMode="decimal" className={inputClass} />
          </Field>
        </ActionForm>
      </section>

      <section className="rounded-lg border border-zinc-800 p-4">
        <h2 className="mb-4 font-medium">Datos de la firm</h2>
        <ActionForm action={updateFirm.bind(null, firm.id)}>
          <Field label="Nombre">
            <input name="name" required defaultValue={firm.name} className={inputClass} />
          </Field>
          <Field label="Sitio web">
            <input name="website" type="url" defaultValue={firm.website ?? ""} className={inputClass} />
          </Field>
          <Field label="Notas">
            <textarea name="notes" rows={3} defaultValue={firm.notes ?? ""} className={inputClass} />
          </Field>
        </ActionForm>
        <div className="mt-6 border-t border-zinc-800 pt-4">
          <DeleteButton
            action={deleteFirm.bind(null, firm.id)}
            label="Borrar prop firm"
            confirmText={`¿Borrar ${firm.name} con todos sus planes?`}
          />
        </div>
      </section>
    </>
  );
}

export async function generateMetadata({ params }: PageProps<"/propfirms/[firmId]">): Promise<Metadata> {
  const { firmId } = await params;
  const firm = isUuid(firmId) ? await getFirm(firmId) : null;
  return { title: firm?.name ?? "Prop firm" };
}

export default function FirmPage({ params }: PageProps<"/propfirms/[firmId]">) {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 p-4 sm:p-6">
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <Firm params={params} />
        </Suspense>
      </main>
    </>
  );
}
