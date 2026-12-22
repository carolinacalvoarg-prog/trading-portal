import type { Metadata } from "next";
import { Suspense } from "react";
import { getProfile } from "@/lib/profile";
import { Nav } from "../nav";
import { PrefsForm } from "./prefs-form";
import { TimeZoneSelect } from "@/components/timezone-select";

async function Form() {
  const { profile } = await getProfile();
  return (
    <PrefsForm
      profile={profile}
      timezoneSelect={
        <TimeZoneSelect
          name="timezone"
          defaultValue={profile.timezone}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
        />
      }
    />
  );
}

export const metadata: Metadata = { title: "Preferencias" };

export default function PreferenciasPage() {
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-xl p-4 sm:p-6">
        <h1 className="mb-6 text-2xl font-semibold">Preferencias</h1>
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <Form />
        </Suspense>
      </main>
    </>
  );
}
