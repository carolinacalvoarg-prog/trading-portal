import { Field, inputClass } from "@/components/fields";
import {
  STAGE_LABEL,
  STATUS_LABEL,
  type Account,
  type Plan,
  type PropFirm,
} from "@/lib/propfirms";

/** Campos del formulario de cuenta, compartidos por alta y edición. */
export function AccountFields({
  firms,
  plans,
  account,
}: {
  firms: PropFirm[];
  plans: Plan[];
  account?: Account;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Prop firm / plan">
        <select name="plan_id" required defaultValue={account?.plan_id ?? ""} className={inputClass}>
          <option value="" disabled>
            Elegí un plan
          </option>
          {firms.map((f) => (
            <optgroup key={f.id} label={f.name}>
              {plans
                .filter((p) => p.firm_id === f.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {f.name} · {p.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </Field>
      <Field label="Número de cuenta">
        <input
          name="account_number"
          required
          defaultValue={account?.account_number ?? ""}
          className={inputClass}
          placeholder="Como figura en Tradovate"
        />
      </Field>
      <Field label="Etapa">
        <select name="stage" defaultValue={account?.stage ?? "challenge"} className={inputClass}>
          {Object.entries(STAGE_LABEL).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Estado">
        <select name="status" defaultValue={account?.status ?? "active"} className={inputClass}>
          {Object.entries(STATUS_LABEL).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Fecha de inicio">
        <input
          name="start_date"
          type="date"
          defaultValue={account?.start_date ?? ""}
          className={inputClass}
        />
      </Field>
      <Field label="Saldo inicial (USD)" help="Vacío = tamaño del plan">
        <input
          name="starting_balance"
          inputMode="decimal"
          defaultValue={account ? String(account.starting_balance) : ""}
          className={inputClass}
        />
      </Field>
      <Field label="Apodo (opcional)">
        <input name="nickname" defaultValue={account?.nickname ?? ""} className={inputClass} />
      </Field>
      <Field label="Notas">
        <input name="notes" defaultValue={account?.notes ?? ""} className={inputClass} />
      </Field>
    </div>
  );
}
