import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field, inputClass } from "@/components/fields";
import { listFirms, listPlans } from "@/lib/propfirms";
import { Nav } from "../nav";
import { createFirm } from "./actions";

async function FirmList() {
  const [firms, plans] = await Promise.all([listFirms(), listPlans()]);
  if (firms.length === 0) {
    return (
      <p className="text-zinc-500">
        Todavía no cargaste ninguna prop firm. Empezá con el formulario de abajo.
      </p>
    );
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {firms.map((f) => {
        const count = plans.filter((p) => p.firm_id === f.id).length;
        return (
          <li key={f.id}>
            <Link
              href={`/propfirms/${f.id}`}
              className="block rounded-lg border border-zinc-800 p-4 hover:border-zinc-600"
            >
              <p className="font-medium">{f.name}</p>
              <p className="text-sm text-zinc-500">
                {count === 1 ? "1 plan" : `${count} planes`}
              </p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export const metadata: Metadata = { title: "Prop firms" };

export default function PropFirmsPage() {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 p-4 sm:p-6">
        <div>
          <h1 className="text-2xl font-semibold">Prop firms</h1>
          <p className="text-sm text-zinc-500">
            Cargá cada firm, sus planes y las reglas de challenge y fondeada.
          </p>
        </div>
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <FirmList />
        </Suspense>
        <section className="rounded-lg border border-zinc-800 p-4">
          <h2 className="mb-4 font-medium">Nueva prop firm</h2>
          <ActionForm action={createFirm} submitLabel="Crear" resetOnSuccess>
            <Field label="Nombre">
              <input name="name" required className={inputClass} placeholder="FundedNext" />
            </Field>
            <Field label="Sitio web (opcional)">
              <input name="website" type="url" className={inputClass} placeholder="https://" />
            </Field>
          </ActionForm>
        </section>
      </main>
    </>
  );
}
