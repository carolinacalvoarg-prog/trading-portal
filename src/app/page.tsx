import { Suspense } from "react";
import { INSTRUMENTS } from "@/lib/instruments";
import { getProfile } from "@/lib/profile";
import { Nav } from "./nav";

async function Summary() {
  const { profile } = await getProfile();
  const names = INSTRUMENTS.filter((i) =>
    profile.instruments.includes(i.code),
  ).map((i) => i.name);

  return (
    <p className="text-zinc-400">
      Zona horaria: {profile.timezone} · Instrumentos:{" "}
      {names.join(", ") || "ninguno"}
    </p>
  );
}

export default function Home() {
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-4xl p-6">
        <h1 className="mb-2 text-2xl font-semibold">Calendario económico</h1>
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <Summary />
        </Suspense>
        <p className="mt-6 rounded-lg border border-dashed border-zinc-700 p-6 text-zinc-500">
          El calendario con las noticias de ForexFactory llega en el paso 2.
        </p>
      </main>
    </>
  );
}
