"use server";

import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/form";
import { getUser } from "@/lib/supabase/server";

/** Marca o desmarca una cuenta como operada en un día (YYYY-MM-DD). */
export async function setOperated(accountId: string, day: string, done: boolean) {
  const { supabase, user } = await getUser();
  if (!user) return { error: "Sesión vencida. Volvé a ingresar." };
  if (!isUuid(accountId) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "Datos inválidos." };

  const { error } = done
    ? await supabase
        .from("account_days")
        .upsert({ account_id: accountId, day }, { onConflict: "account_id,day", ignoreDuplicates: true })
    : await supabase.from("account_days").delete().eq("account_id", accountId).eq("day", day);
  if (error) return { error: "No se pudo guardar. Probá de nuevo." };
  revalidatePath("/hoy");
  return { ok: true };
}
