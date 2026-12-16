import { Suspense } from "react";
import Link from "next/link";
import { getProfile } from "@/lib/profile";
import { Nav } from "../../nav";
import { ImportForm } from "./import-form";

async function Form() {
  const { profile } = await getProfile();
  const timezones = ["UTC", ...Intl.supportedValuesOf("timeZone").filter((t) => t !== "UTC")];
  return <ImportForm timezones={timezones} defaultTz={profile.timezone} />;
}

export default function ImportPage() {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 p-6">
        <div>
          <Link href="/journal" className="text-sm text-zinc-500 hover:text-zinc-300">
            ← Journal
          </Link>
          <h1 className="text-2xl font-semibold">Importar de Tradovate</h1>
          <p className="text-sm text-zinc-500">
            En Tradovate: Orders → exportar CSV. Se toman solo las órdenes ejecutadas y se
            arman los trades (de posición 0 a 0). Podés importar el mismo período varias veces
            sin duplicar.
          </p>
        </div>
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <Form />
        </Suspense>
      </main>
    </>
  );
}
