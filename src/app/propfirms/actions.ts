"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { isUuid, num, text } from "@/lib/form";
import { DRAWDOWN_LABEL, RULE_FIELDS, type Stage } from "@/lib/propfirms";
import { getUser } from "@/lib/supabase/server";

const SESSION_ERROR = { error: "Sesión vencida. Volvé a ingresar." };
const SAVE_ERROR = { error: "No se pudo guardar. Probá de nuevo." };

function firmFields(fd: FormData) {
  return {
    name: text(fd, "name"),
    website: text(fd, "website"),
    notes: text(fd, "notes"),
  };
}

export async function createFirm(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  const fields = firmFields(fd);
  if (!fields.name) return { error: "Poné el nombre de la prop firm." };

  const { data, error } = await supabase
    .from("prop_firms")
    .insert(fields)
    .select("id")
    .single();
  if (error) return SAVE_ERROR;
  redirect(`/propfirms/${data.id}`);
}

export async function updateFirm(
  id: string,
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  const fields = firmFields(fd);
  if (!fields.name) return { error: "Poné el nombre de la prop firm." };

  const { error } = await supabase.from("prop_firms").update(fields).eq("id", id);
  if (error) return SAVE_ERROR;
  revalidatePath("/propfirms", "layout");
  return { ok: true };
}

export async function deleteFirm(id: string): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  const { error } = await supabase.from("prop_firms").delete().eq("id", id);
  if (error) {
    return { error: "No se puede borrar: tiene cuentas cargadas. Borralas primero." };
  }
  revalidatePath("/propfirms", "layout");
  redirect("/propfirms");
}

function planFields(fd: FormData) {
  return {
    name: text(fd, "name"),
    account_size: num(fd, "account_size"),
    price: num(fd, "price"),
    notes: text(fd, "notes"),
  };
}

function validatePlan(p: ReturnType<typeof planFields>): string | null {
  if (!p.name) return "Poné el nombre del plan.";
  if (p.account_size == null || !(p.account_size > 0)) return "El tamaño de cuenta tiene que ser mayor a 0.";
  if (p.price != null && Number.isNaN(p.price)) return "El precio no es un número válido.";
  return null;
}

export async function createPlan(
  firmId: string,
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  if (!isUuid(firmId)) return SAVE_ERROR;
  const fields = planFields(fd);
  const invalid = validatePlan(fields);
  if (invalid) return { error: invalid };

  const { data, error } = await supabase
    .from("plans")
    .insert({ ...fields, firm_id: firmId })
    .select("id")
    .single();
  if (error) return SAVE_ERROR;
  redirect(`/propfirms/${firmId}/${data.id}`);
}

function rulesFor(stage: Stage, fd: FormData) {
  const row: Record<string, string | number | null> = { stage };
  for (const f of RULE_FIELDS) {
    if (!f.stages.includes(stage)) continue;
    const v = num(fd, `${stage}.${f.key}`);
    if (v != null && (Number.isNaN(v) || v < 0)) {
      throw new Error(`"${f.label}" no es un número válido.`);
    }
    if (v != null && f.unit === "int" && !Number.isInteger(v)) {
      throw new Error(`"${f.label}" tiene que ser un número entero.`);
    }
    if (v != null && f.unit === "pct" && v > 100) {
      throw new Error(`"${f.label}" no puede superar 100%.`);
    }
    row[f.key] = v;
  }
  const dd = text(fd, `${stage}.drawdown_type`);
  row.drawdown_type = dd && dd in DRAWDOWN_LABEL ? dd : null;
  row.notes = text(fd, `${stage}.notes`);
  return row;
}

/** Guarda los datos del plan y las reglas de challenge y fondeada. */
export async function savePlan(
  planId: string,
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  const fields = planFields(fd);
  const invalid = validatePlan(fields);
  if (invalid) return { error: invalid };

  let rules;
  try {
    rules = (["challenge", "funded"] as Stage[]).map((s) => ({
      ...rulesFor(s, fd),
      plan_id: planId,
    }));
  } catch (e) {
    return { error: (e as Error).message };
  }

  const { error } = await supabase.from("plans").update(fields).eq("id", planId);
  if (error) return SAVE_ERROR;
  const { error: rulesError } = await supabase
    .from("plan_rules")
    .upsert(rules, { onConflict: "plan_id,stage" });
  if (rulesError) return SAVE_ERROR;

  revalidatePath("/propfirms", "layout");
  revalidatePath("/cuentas", "layout");
  revalidatePath("/simulador", "layout");
  return { ok: true };
}

export async function deletePlan(planId: string, firmId: string): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return SESSION_ERROR;
  const { error } = await supabase.from("plans").delete().eq("id", planId);
  if (error) {
    return { error: "No se puede borrar: hay cuentas (reales o del simulador) con este plan. Borralas primero." };
  }
  revalidatePath("/propfirms", "layout");
  redirect(`/propfirms/${firmId}`);
}
