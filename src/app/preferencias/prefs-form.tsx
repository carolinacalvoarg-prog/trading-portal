"use client";

import { useActionState } from "react";
import type { Profile } from "@/lib/profile";
import { INSTRUMENTS } from "@/lib/instruments";
import { COUNTRIES } from "@/lib/countries";
import { savePreferences, type PrefsState } from "./actions";

const field = "rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2";

export function PrefsForm({
  profile,
  timezones,
}: {
  profile: Profile;
  timezones: string[];
}) {
  const [state, action, pending] = useActionState<PrefsState, FormData>(
    savePreferences,
    {},
  );

  return (
    <form action={action} className="flex flex-col gap-6">
      <label className="flex flex-col gap-1 text-sm">
        País
        <select name="country" defaultValue={profile.country} className={field}>
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Zona horaria
        <select name="timezone" defaultValue={profile.timezone} className={field}>
          {timezones.map((tz) => (
            <option key={tz} value={tz}>
              {tz}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="mb-1">Instrumentos</legend>
        {INSTRUMENTS.map((i) => (
          <label key={i.code} className="flex items-center gap-2">
            <input
              type="checkbox"
              name="instruments"
              value={i.code}
              defaultChecked={profile.instruments.includes(i.code)}
            />
            {i.name}{" "}
            <span className="text-zinc-500">({i.currencies.join(", ")})</span>
          </label>
        ))}
      </fieldset>

      <label className="flex flex-col gap-1 text-sm">
        Impacto mínimo de noticias
        <select
          name="min_impact"
          defaultValue={profile.min_impact}
          className={field}
        >
          <option value="Low">Bajo</option>
          <option value="Medium">Medio</option>
          <option value="High">Alto</option>
        </select>
      </label>

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-emerald-600 px-4 py-2 font-medium hover:bg-emerald-500 disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Guardar"}
        </button>
        {state.ok && <span className="text-sm text-emerald-400">Guardado.</span>}
        {state.error && (
          <span role="alert" className="text-sm text-red-400">
            {state.error}
          </span>
        )}
      </div>
    </form>
  );
}
