"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import type { FormState } from "@/components/action-form";
import { getQqqTrade, hasAlpacaKeys } from "@/lib/alpaca";
import { isPlausibleRatio, RATIO_COOKIE } from "@/lib/mnq";
import { parseAmount } from "@/lib/risk";
import { getUser } from "@/lib/supabase/server";

/** Compara el precio de MNQ que ve Caro con QQQ en este instante y guarda la relación por el día. */
export async function calibrate(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await getUser();
  if (!user) return { error: "Sesión vencida. Volvé a ingresar." };
  const mnq = parseAmount(String(formData.get("mnq") ?? ""));
  if (!mnq) return { error: "Poné el precio de MNQ." };
  if (!hasAlpacaKeys()) return { error: "Faltan las claves de Alpaca." };

  let trade;
  try {
    trade = await getQqqTrade();
  } catch (e) {
    console.error("muros, ajuste:", e);
    return { error: "No se pudo leer QQQ. Probá de nuevo." };
  }
  if (Date.now() - Date.parse(trade.time) > 2 * 60e3) {
    return { error: "QQQ no está operando ahora. Hacelo con la bolsa de Nueva York abierta." };
  }
  const value = mnq / trade.price;
  if (!isPlausibleRatio(value)) return { error: "Ese precio no parece de MNQ. Revisalo." };

  (await cookies()).set(RATIO_COOKIE, JSON.stringify({ value, time: trade.time }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 12 * 3600,
  });
  revalidatePath("/muros");
  return { ok: true };
}

export async function clearCalibration() {
  const { user } = await getUser();
  if (!user) return;
  (await cookies()).delete(RATIO_COOKIE);
  revalidatePath("/muros");
}
