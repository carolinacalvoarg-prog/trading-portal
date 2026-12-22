import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, DeleteButton } from "@/components/action-form";
import { Field, inputClass } from "@/components/fields";
import { isUuid } from "@/lib/form";
import {
  DRAWDOWN_LABEL,
  RULE_FIELDS,
  STAGE_LABEL,
  getFirm,
  getPlan,
  type PlanRules,
  type Stage,
} from "@/lib/propfirms";
import { Nav } from "../../../nav";
import { deletePlan, savePlan } from "../../actions";

const UNIT_SUFFIX = { usd: "USD", pct: "%", int: "" };

function StageRules({ stage, rules }: { stage: Stage; rules?: PlanRules }) {
  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border border-zinc-800 p-4">
      <legend className="px-1 font-medium">{STAGE_LABEL[stage]}</legend>
      {RULE_FIELDS.filter((f) => f.stages.includes(stage)).map((f) => {
        const value = rules?.[f.key];
        const suffix = UNIT_SUFFIX[f.unit];
        return (
          <Field key={f.key} label={suffix ? `${f.label} (${suffix})` : f.label} help={f.help}>
            <input
              name={`${stage}.${f.key}`}
              inputMode={f.unit === "int" ? "numeric" : "decimal"}
              defaultValue={value == null ? "" : String(value)}
              className={inputClass}
            />
          </Field>
        );
      })}
      <Field label="Tipo de drawdown">
        <select
          name={`${stage}.drawdown_type`}
          defaultValue={rules?.drawdown_type ?? ""}
          className={inputClass}
        >
          <option value="">—</option>
          {Object.entries(DRAWDOWN_LABEL).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Otras reglas / notas">
        <textarea
          name={`${stage}.notes`}
          rows={3}
          defaultValue={rules?.notes ?? ""}
          className={inputClass}
          placeholder="Ej. no operar en noticias de alto impacto, cerrar antes de las 16:59 ET…"
        />
      </Field>
    </fieldset>
  );
}

async function PlanEditor({
  params,
}: {
  params: Promise<{ firmId: string; planId: string }>;
}) {
  const { firmId, planId } = await params;
  if (!isUuid(firmId) || !isUuid(planId)) notFound();
  const [firm, data] = await Promise.all([getFirm(firmId), getPlan(planId)]);
  if (!firm || !data || data.plan.firm_id !== firm.id) notFound();
  const { plan, rules } = data;

  return (
    <>
      <div>
        <Link href={`/propfirms/${firm.id}`} className="text-sm text-zinc-500 hover:text-zinc-300">
          ← {firm.name}
        </Link>
        <h1 className="text-2xl font-semibold">{plan.name}</h1>
        <p className="text-sm text-zinc-500">
          Dejá vacío lo que no aplique. Los montos van en USD.
        </p>
      </div>

      <ActionForm action={savePlan.bind(null, plan.id)} className="flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Nombre">
            <input name="name" required defaultValue={plan.name} className={inputClass} />
          </Field>
          <Field label="Tamaño de cuenta (USD)">
            <input
              name="account_size"
              required
              inputMode="decimal"
              defaultValue={String(plan.account_size)}
              className={inputClass}
            />
          </Field>
          <Field label="Precio (USD)">
            <input
              name="price"
              inputMode="decimal"
              defaultValue={plan.price == null ? "" : String(plan.price)}
              className={inputClass}
            />
          </Field>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <StageRules stage="challenge" rules={rules.challenge} />
          <StageRules stage="funded" rules={rules.funded} />
        </div>
        <Field label="Notas del plan">
          <textarea name="notes" rows={2} defaultValue={plan.notes ?? ""} className={inputClass} />
        </Field>
      </ActionForm>

      <div className="border-t border-zinc-800 pt-4">
        <DeleteButton
          action={deletePlan.bind(null, plan.id, firm.id)}
          label="Borrar plan"
          confirmText={`¿Borrar el plan ${plan.name}?`}
        />
      </div>
    </>
  );
}

export async function generateMetadata({ params }: PageProps<"/propfirms/[firmId]/[planId]">): Promise<Metadata> {
  const { firmId, planId } = await params;
  if (!isUuid(firmId) || !isUuid(planId)) return { title: "Plan" };
  const [firm, data] = await Promise.all([getFirm(firmId), getPlan(planId)]);
  return { title: firm && data ? `${data.plan.name} · ${firm.name}` : "Plan" };
}

export default function PlanPage({ params }: PageProps<"/propfirms/[firmId]/[planId]">) {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 sm:p-6">
        <Suspense fallback={<p className="text-zinc-600">Cargando…</p>}>
          <PlanEditor params={params} />
        </Suspense>
      </main>
    </>
  );
}
