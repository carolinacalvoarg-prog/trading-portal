"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { isUuid, num, text } from "@/lib/form";
import { STAGE_LABEL, STATUS_LABEL } from "@/lib/propfirms";
import { listAdjustments, listPayouts, pnlByAccount, sumByAccount } from "@/lib/journal";
import { getUser } from "@/lib/supabase/server";

const SESSION_ERROR = { error: "Sesión vencida. Volvé a ingresar." };

function accountFields(fd: FormData) {
  const stage = text(fd, "stage") ?? "challenge";
  const status = text(fd, "status") ?? "active";
  return {
    plan_id: text(fd, "plan_id"),
    stage,
    status,
    account_number: text(fd, "account_number"),
    nickname: text(fd, "nickname"),
    start_date: text(fd, "start_date"),
    starting_balance: num(fd, "starting_balance"),
    notes: text(fd, "notes"),
  };
}

type Fields = ReturnType<typeof accountFields>;

async function validate(fields: Fields) {
  const { supabase, user } = await getUser();
  if (!user) return { error: SESSION_ERROR.error };
  if (!isUuid(fields.plan_id)) return { error: "Elegí el plan de la cuenta." };
  if (!fields.account_number) return { error: "Poné el número de cuenta." };
  if (!(fields.stage in STAGE_LABEL)) return { error: "Etapa inválida." };
  if (!(fields.status in STATUS_LABEL)) return { error: "Estado inválido." };
  if (fields.start_date && !/^\d{4}-\d{2}-\d{2}$/.test(fields.start_date)) {
    return { error: "Fecha de inicio inválida." };
  }
  if (fields.starting_balance != null && !(fields.starting_balance > 0)) {
    return { error: "El saldo inicial tiene que ser un número mayor a 0." };
  }

  // Sin saldo inicial, usa el tamaño del plan.
  const { data: plan } = await supabase
    .from("plans")
    .select("account_size")
    .eq("id", fields.plan_id)
    .maybeSingle();
  if (!plan) return { error: "Elegí el plan de la cuenta." };

  return {
    supabase,
    row: {
      ...fields,
      start_date: fields.start_date ?? undefined,
      starting_balance: fields.starting_balance ?? Number(plan.account_size),
    },
  };
}

function saveError(code?: string): FormState {
  if (code === "23505") return { error: "Ya tenés una cuenta con ese número." };
  return { error: "No se pudo guardar. Probá de nuevo." };
}

export async function createAccount(_prev: FormState, fd: FormData): Promise<FormState> {
  const v = await validate(accountFields(fd));
  if ("error" in v) return { error: v.error };
  const { error } = await v.supabase.from("accounts").insert(v.row);
  if (error) return saveError(error.code);
  revalidatePath("/cuentas", "layout");
  return { ok: true };
}

export async function updateAccount(
  id: string,
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const v = await validate(accountFields(fd));
  if ("error" in v) return { error: v.error };
  const { error } = await v.supabase.from("accounts").update(v.row).eq("id", id);
  if (error) return saveError(error.code);
  revalidatePath("/cuentas", "layout");
  return { ok: true };
}

export async function deleteAccount(id: string): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  const { error } = await supabase.from("accounts").delete().eq("id", id);
  if (error) return { error: "No se pudo borrar. Probá de nuevo." };
  revalidatePath("/cuentas", "layout");
  redirect("/cuentas");
}

/** Borra todas las operaciones (órdenes y trades) de una cuenta; la cuenta queda. */
export async function clearAccountTrades(id: string): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  if (!isUuid(id)) return { error: "Cuenta inválida." };
  const { error: e1 } = await supabase.from("trades").delete().eq("account_id", id);
  const { error: e2 } = await supabase.from("fills").delete().eq("account_id", id);
  if (e1 || e2) return { error: "No se pudieron borrar las operaciones. Probá de nuevo." };
  revalidatePath("/journal", "layout");
  revalidatePath("/cuentas", "layout");
  return { ok: true };
}

/** Corrige el saldo actual: guarda la diferencia con el calculado como ajuste. Vacío = volver al calculado. */
export async function setBalance(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  if (!isUuid(id)) return { error: "Cuenta inválida." };
  const balance = num(fd, "balance");
  if (balance != null && !Number.isFinite(balance)) return { error: "Saldo inválido." };
  let adjustment = 0;
  if (balance != null) {
    const { data: acc } = await supabase.from("accounts").select("starting_balance").eq("id", id).maybeSingle();
    if (!acc) return { error: "Cuenta inválida." };
    const pnl = (await pnlByAccount([id])).get(id) ?? 0;
    const withdrawn = sumByAccount(await listPayouts([id])).get(id) ?? 0;
    const adjusted = sumByAccount(await listAdjustments([id])).get(id) ?? 0;
    adjustment = Math.round((balance - Number(acc.starting_balance) - pnl + withdrawn - adjusted) * 100) / 100;
  }
  const { error } = await supabase.from("accounts").update({ balance_adjustment: adjustment }).eq("id", id);
  if (error) {
    return {
      error:
        error.code === "42703" || error.code === "PGRST204"
          ? "Falta correr la migración 0005_saldo en Supabase."
          : "No se pudo guardar. Probá de nuevo.",
    };
  }
  revalidatePath("/cuentas", "layout");
  return { ok: true };
}

/** Registra un retiro de la cuenta. */
export async function addPayout(accountId: string, prev: FormState, fd: FormData): Promise<FormState> {
  return addMovement("payout", accountId, prev, fd);
}

/** Registra un ajuste de saldo de la prop firm (positivo o negativo). */
export async function addAdjustment(accountId: string, prev: FormState, fd: FormData): Promise<FormState> {
  return addMovement("adjustment", accountId, prev, fd);
}

async function addMovement(
  kind: "payout" | "adjustment",
  accountId: string,
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  if (!isUuid(accountId)) return { error: "Cuenta inválida." };
  const paidOn = text(fd, "paid_on");
  const amount = num(fd, "amount");
  if (!paidOn || !/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) return { error: "Poné la fecha." };
  if (kind === "payout" && (amount == null || !(amount > 0))) {
    return { error: "El monto tiene que ser mayor a 0." };
  }
  if (kind === "adjustment" && (amount == null || !Number.isFinite(amount) || amount === 0)) {
    return { error: "Poné el monto, con signo menos si te restaron (ej. -430,02)." };
  }
  const { error } = await supabase
    .from("payouts")
    .insert({ account_id: accountId, kind, paid_on: paidOn, amount, notes: text(fd, "notes") });
  if (error) {
    return {
      error:
        error.code === "42P01" || error.code === "PGRST205"
          ? "Falta correr la migración 0006_retiros en Supabase."
          : "No se pudo guardar. Probá de nuevo.",
    };
  }
  revalidatePath("/cuentas", "layout");
  revalidatePath("/journal", "layout");
  return { ok: true };
}

export async function deletePayout(id: string): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  if (!isUuid(id)) return { error: "Movimiento inválido." };
  const { error } = await supabase.from("payouts").delete().eq("id", id);
  if (error) return { error: "No se pudo borrar. Probá de nuevo." };
  revalidatePath("/cuentas", "layout");
  revalidatePath("/journal", "layout");
  return { ok: true };
}
