"use client";

import { useState } from "react";
import { ActionForm, type FormState } from "@/components/action-form";
import { Field, inputClass } from "@/components/fields";

export type BuyOption = { id: string; name: string; price: number | null };

export function BuyForm({
  action,
  groups,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  groups: { firm: string; plans: BuyOption[] }[];
}) {
  const plans = groups.flatMap((g) => g.plans);
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [cost, setCost] = useState(plans[0]?.price != null ? String(plans[0].price) : "");
  return (
    <ActionForm action={action} submitLabel="Comprar">
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
        <Field label="Challenge">
          <select
            name="plan_id"
            value={planId}
            onChange={(e) => {
              setPlanId(e.target.value);
              const price = plans.find((p) => p.id === e.target.value)?.price;
              setCost(price != null ? String(price) : "");
            }}
            className={inputClass}
          >
            {groups.map((g) => (
              <optgroup key={g.firm} label={g.firm}>
                {g.plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {g.firm} · {p.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field label="Cantidad">
          <input name="qty" type="number" min={1} max={50} defaultValue={1} required className={inputClass} />
        </Field>
        <Field label="Precio de cada uno (USD)">
          <input
            name="cost"
            inputMode="decimal"
            required
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>
    </ActionForm>
  );
}
