import { Suspense } from "react";
import { getProfile } from "@/lib/profile";
import { Nav } from "../nav";
import { PrefsForm } from "./prefs-form";

async function Form() {
  const { profile } = await getProfile();
  const timezones = Intl.supportedValuesOf("timeZone");
  return <PrefsForm profile={profile} timezones={timezones} />;
}

export default function PreferenciasPage() {
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-xl p-6">
        <h1 className="mb-6 text-2xl font-semibold">Preferencias</h1>
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <Form />
        </Suspense>
      </main>
    </>
  );
}
