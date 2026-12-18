import { connection } from "next/server";
import {
  filterEvents,
  formatTime,
  groupByDay,
  dayKey,
  type CalendarEvent,
} from "@/lib/calendar";
import { getWeekEvents } from "@/lib/forexfactory";
import { INSTRUMENTS, currenciesFor } from "@/lib/instruments";
import type { Impact } from "@/lib/profile";
import { getProfile } from "@/lib/profile";

const IMPACT_STYLE: Record<string, string> = {
  High: "bg-red-500",
  Medium: "bg-orange-400",
  Low: "bg-yellow-300",
  Holiday: "bg-zinc-500",
};

const IMPACT_LABEL: Record<string, string> = {
  High: "Alto",
  Medium: "Medio",
  Low: "Bajo",
  Holiday: "Feriado",
};

const IMPACTS: Impact[] = ["Low", "Medium", "High"];

type Search = { [key: string]: string | string[] | undefined };

function asList(v: string | string[] | undefined): string[] {
  if (!v) return [];
  return (Array.isArray(v) ? v : [v]).flatMap((s) => s.split(","));
}

export async function CalendarView({ searchParams }: { searchParams: Promise<Search> }) {
  const [params, { profile }] = await Promise.all([searchParams, getProfile()]);
  await connection();
  const now = new Date();
  const tz = profile.timezone;

  const extra = asList(params.extra).filter(
    (c) =>
      INSTRUMENTS.some((i) => i.code === c) && !profile.instruments.includes(c),
  );
  const impactParam = String(params.impact ?? "");
  const minImpact = (IMPACTS as string[]).includes(impactParam)
    ? (impactParam as Impact)
    : profile.min_impact;

  const active = [...profile.instruments, ...extra];
  const currencies = currenciesFor(active);

  let events: CalendarEvent[] = [];
  let error: string | null = null;
  try {
    events = await getWeekEvents();
  } catch {
    error =
      "No se pudo descargar el calendario de ForexFactory. Probá de nuevo en unos minutos.";
  }

  const days = groupByDay(filterEvents(events, currencies, minImpact), tz);
  const today = dayKey(now, tz);
  const nextId = days
    .flatMap((d) => d.events)
    .find((e) => e.time > now && e.impact !== "Holiday")?.id;

  return (
    <>
      <form
        method="get"
        className="mb-6 flex flex-wrap items-end gap-4 rounded-lg border border-zinc-800 p-3 text-sm sm:p-4"
      >
        <fieldset className="flex flex-wrap gap-3">
          <legend className="mb-1 text-zinc-400">Instrumentos</legend>
          {INSTRUMENTS.map((i) => {
            const mine = profile.instruments.includes(i.code);
            return (
              <label key={i.code} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  name={mine ? undefined : "extra"}
                  value={i.code}
                  defaultChecked={mine || extra.includes(i.code)}
                  disabled={mine}
                  title={mine ? "De tus preferencias" : undefined}
                />
                {i.code}
              </label>
            );
          })}
        </fieldset>
        <label className="flex flex-col gap-1">
          <span className="text-zinc-400">Impacto mínimo</span>
          <select
            name="impact"
            defaultValue={minImpact}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1"
          >
            {IMPACTS.map((i) => (
              <option key={i} value={i}>
                {IMPACT_LABEL[i]}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded-md bg-zinc-800 px-3 py-1.5 hover:bg-zinc-700">
          Aplicar
        </button>
      </form>

      <p className="mb-4 text-sm text-zinc-500">
        Horarios en {tz} · Monedas: {currencies.join(", ") || "ninguna"}
      </p>

      {error && (
        <p role="alert" className="rounded-lg border border-red-900 bg-red-950/40 p-4 text-red-300">
          {error}
        </p>
      )}

      {!error && days.length === 0 && (
        <p className="rounded-lg border border-dashed border-zinc-700 p-6 text-zinc-500">
          No hay noticias esta semana para tus filtros.
        </p>
      )}

      <div className="flex flex-col gap-6">
        {days.map((day) => (
          <section key={day.key}>
            <h2
              className={`mb-2 text-sm font-semibold capitalize ${
                day.key === today ? "text-emerald-400" : "text-zinc-300"
              }`}
            >
              {day.label}
              {day.key === today && " · hoy"}
            </h2>
            <ul className="divide-y divide-zinc-800 border-t border-zinc-800 text-sm sm:hidden">
              {day.events.map((e) => {
                const past = e.time < now;
                const next = e.id === nextId;
                return (
                  <li
                    key={e.id}
                    className={`flex gap-3 px-1 py-2 ${past ? "text-zinc-600" : ""} ${
                      next ? "rounded-md bg-emerald-950/40" : ""
                    }`}
                  >
                    <span className="flex w-14 shrink-0 flex-col tabular-nums">
                      {e.impact === "Holiday" ? "Todo el día" : formatTime(e.time, tz)}
                      <span className="flex items-center gap-1 text-xs text-zinc-500">
                        <span
                          className={`inline-block size-2 rounded-full ${IMPACT_STYLE[e.impact] ?? "bg-zinc-700"}`}
                          title={IMPACT_LABEL[e.impact] ?? e.impact}
                        />
                        {e.currency}
                      </span>
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span>
                        {e.title}
                        {next && (
                          <span className="ml-2 rounded bg-emerald-700 px-1.5 text-xs text-zinc-50">próximo</span>
                        )}
                      </span>
                      {(e.forecast || e.previous) && (
                        <span className="text-xs tabular-nums text-zinc-500">
                          {e.forecast && <>Pron. {e.forecast}</>}
                          {e.forecast && e.previous && " · "}
                          {e.previous && <>Ant. {e.previous}</>}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
            <table className="hidden w-full text-sm sm:table">
              <thead className="text-left text-xs text-zinc-500">
                <tr>
                  <th className="w-16 py-1 font-normal">Hora</th>
                  <th className="w-14 font-normal">Moneda</th>
                  <th className="w-20 font-normal">Impacto</th>
                  <th className="font-normal">Evento</th>
                  <th className="w-20 text-right font-normal">Pronóstico</th>
                  <th className="w-20 text-right font-normal">Anterior</th>
                </tr>
              </thead>
              <tbody>
                {day.events.map((e) => {
                  const past = e.time < now;
                  const next = e.id === nextId;
                  return (
                    <tr
                      key={e.id}
                      className={`border-t border-zinc-800 ${past ? "text-zinc-600" : ""} ${
                        next ? "bg-emerald-950/40" : ""
                      }`}
                    >
                      <td className="py-1.5 tabular-nums">
                        {e.impact === "Holiday" ? "Todo el día" : formatTime(e.time, tz)}
                      </td>
                      <td>{e.currency}</td>
                      <td>
                        <span className="flex items-center gap-1.5">
                          <span
                            className={`inline-block h-2.5 w-2.5 rounded-full ${
                              IMPACT_STYLE[e.impact] ?? "bg-zinc-700"
                            }`}
                          />
                          {IMPACT_LABEL[e.impact] ?? e.impact}
                        </span>
                      </td>
                      <td>
                        {e.title}
                        {next && (
                          <span className="ml-2 rounded bg-emerald-700 px-1.5 text-xs text-zinc-50">
                            próximo
                          </span>
                        )}
                      </td>
                      <td className="text-right tabular-nums">{e.forecast}</td>
                      <td className="text-right tabular-nums">{e.previous}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        ))}
      </div>
      <p className="mt-8 text-xs text-zinc-600">
        Datos: export semanal de ForexFactory, actualizado cada 15 minutos.
      </p>
    </>
  );
}
