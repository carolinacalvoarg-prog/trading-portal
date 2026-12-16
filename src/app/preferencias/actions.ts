"use server";

import { revalidatePath } from "next/cache";
import { INSTRUMENTS } from "@/lib/instruments";
import { COUNTRIES } from "@/lib/countries";
import { getUser } from "@/lib/supabase/server";

export type PrefsState = { ok?: boolean; error?: string };

const IMPACTS = ["Low", "Medium", "High"];

export async function savePreferences(
  _prev: PrefsState,
  formData: FormData,
): Promise<PrefsState> {
  const { supabase, user } = await getUser();
  if (!user) return { error: "Sesión vencida. Volvé a ingresar." };

  const country = String(formData.get("country") ?? "");
  const timezone = String(formData.get("timezone") ?? "");
  const min_impact = String(formData.get("min_impact") ?? "");
  const instruments = formData
    .getAll("instruments")
    .map(String)
    .filter((c) => INSTRUMENTS.some((i) => i.code === c));

  if (!COUNTRIES.some((c) => c.code === country)) {
    return { error: "País inválido." };
  }
  if (!Intl.supportedValuesOf("timeZone").includes(timezone)) {
    return { error: "Zona horaria inválida." };
  }
  if (!IMPACTS.includes(min_impact)) {
    return { error: "Impacto inválido." };
  }

  const { error } = await supabase.from("profiles").upsert({
    id: user.id,
    country,
    timezone,
    instruments,
    min_impact,
    updated_at: new Date().toISOString(),
  });

  if (error) return { error: "No se pudo guardar. Probá de nuevo." };

  revalidatePath("/", "layout");
  return { ok: true };
}
