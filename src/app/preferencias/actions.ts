"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { INSTRUMENTS } from "@/lib/instruments";
import { COUNTRIES } from "@/lib/countries";
import { getUser } from "@/lib/supabase/server";
import { isValidTimeZone, normalizeTimeZone } from "@/lib/timezones";
import { isTheme, THEME_COOKIE, type Theme } from "@/lib/theme";

export type PrefsState = { ok?: boolean; error?: string; theme?: Theme };

const IMPACTS = ["Low", "Medium", "High"];

export async function savePreferences(
  _prev: PrefsState,
  formData: FormData,
): Promise<PrefsState> {
  const { supabase, user } = await getUser();
  if (!user) return { error: "Sesión vencida. Volvé a ingresar." };

  const country = String(formData.get("country") ?? "");
  const timezone = normalizeTimeZone(String(formData.get("timezone") ?? ""));
  const min_impact = String(formData.get("min_impact") ?? "");
  const theme = String(formData.get("theme") ?? "");
  const instruments = formData
    .getAll("instruments")
    .map(String)
    .filter((c) => INSTRUMENTS.some((i) => i.code === c));

  if (!COUNTRIES.some((c) => c.code === country)) {
    return { error: "País inválido." };
  }
  if (!isValidTimeZone(timezone)) {
    return { error: "Zona horaria inválida." };
  }
  if (!IMPACTS.includes(min_impact)) {
    return { error: "Impacto inválido." };
  }
  if (!isTheme(theme)) {
    return { error: "Tema inválido." };
  }

  const { error } = await supabase.from("profiles").upsert({
    id: user.id,
    country,
    timezone,
    instruments,
    min_impact,
    theme,
    updated_at: new Date().toISOString(),
  });

  if (error) return { error: "No se pudo guardar. Probá de nuevo." };

  await setThemeCookie(theme);
  revalidatePath("/", "layout");
  return { ok: true, theme };
}

export async function setThemeCookie(theme: Theme) {
  (await cookies()).set(THEME_COOKIE, theme, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}
