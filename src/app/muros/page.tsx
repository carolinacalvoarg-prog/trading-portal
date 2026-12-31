import type { Metadata } from "next";
import { Suspense } from "react";
import { Nav } from "../nav";
import { WallsView } from "./walls-view";

export const metadata: Metadata = { title: "Muros" };

export default function MurosPage() {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold">Muros del Nasdaq</h1>
          <p className="text-sm text-zinc-500">
            Precios donde se concentran las opciones de QQQ, pasados a MNQ.
          </p>
        </div>
        <Suspense fallback={<p className="text-zinc-600">Calculando muros…</p>}>
          <WallsView />
        </Suspense>
      </main>
    </>
  );
}
