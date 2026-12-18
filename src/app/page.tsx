import { Suspense } from "react";
import { Nav } from "./nav";
import { CalendarView } from "./calendar-view";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-5xl p-4 sm:p-6">
        <h1 className="mb-4 text-2xl font-semibold">Calendario económico</h1>
        <Suspense fallback={<p className="text-zinc-600">Cargando calendario…</p>}>
          <CalendarView searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
