"use client";

import { useState, useSyncExternalStore } from "react";
import { Field, inputClass } from "@/components/fields";
import { DEFAULT_RISKS, RISK_PRODUCTS, parseAmount, sizePosition } from "@/lib/risk";
import { POINT_VALUE } from "@/lib/tradovate";

const STORAGE_KEY = "calculadora-riesgo";

type Saved = {
  product: string;
  risks: number[];
  /** SL en puntos por instrumento: 25 puntos no significan lo mismo en Nasdaq que en oro. */
  stops: Record<string, number[]>;
};

const DEFAULTS: Saved = {
  product: "MNQ",
  risks: DEFAULT_RISKS,
  stops: Object.fromEntries(RISK_PRODUCTS.map((p) => [p.code, p.stops])),
};

function isAmountList(v: unknown): v is number[] {
  return Array.isArray(v) && v.length > 0 && v.every((n) => Number.isFinite(n) && n > 0);
}

function parseSaved(raw: string | null): Saved {
  if (!raw) return DEFAULTS;
  try {
    const v = JSON.parse(raw) as Partial<Saved> | null;
    return {
      product: RISK_PRODUCTS.some((p) => p.code === v?.product) ? v!.product! : DEFAULTS.product,
      risks: isAmountList(v?.risks) ? v.risks : DEFAULTS.risks,
      stops: Object.fromEntries(
        RISK_PRODUCTS.map((p) => {
          const saved = v?.stops?.[p.code];
          return [p.code, isAmountList(saved) ? saved : p.stops];
        }),
      ),
    };
  } catch {
    return DEFAULTS;
  }
}

// La tabla se guarda en el navegador. `memory` la mantiene si el navegador no deja guardar.
let memory: string | null = null;
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) onChange();
  };
  listeners.add(onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function readRaw() {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? memory;
  } catch {
    return memory;
  }
}

function save(next: Saved) {
  memory = JSON.stringify(next);
  try {
    localStorage.setItem(STORAGE_KEY, memory);
  } catch {
    // Sin almacenamiento (modo privado): queda en memoria hasta recargar.
  }
  listeners.forEach((l) => l());
}

const num = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2, useGrouping: "always" });
const usd = (n: number) => `${num.format(n)} USD`;
const contractsLabel = (n: number) => `${num.format(n)} ${n === 1 ? "contrato" : "contratos"}`;

const addSorted = (list: number[], n: number) =>
  list.includes(n) ? list : [...list, n].sort((a, b) => a - b);

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="rounded px-2 py-1 text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
    >
      ×
    </button>
  );
}

export function RiskCalculator() {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const saved = parseSaved(raw);
  const { product, risks } = saved;
  const stops = saved.stops[product];

  const [riskText, setRiskText] = useState("500");
  // null = todavía no escribió un SL para este instrumento: se usa el primero de la tabla.
  const [stopText, setStopText] = useState<string | null>(null);
  const shownStop = stopText ?? String(stops[0]).replace(".", ",");

  const risk = parseAmount(riskText);
  const stop = parseAmount(shownStop);
  const result = risk && stop ? sizePosition(product, risk, stop) : null;
  const inTable = risk != null && stop != null && risks.includes(risk) && stops.includes(stop);

  const setStops = (next: number[]) =>
    save({ ...saved, stops: { ...saved.stops, [product]: next } });

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Contratos por riesgo</h1>
        <p className="text-sm text-zinc-500">
          Cada punto del {product} vale {usd(POINT_VALUE[product])} por contrato.
        </p>
      </div>

      <section className="flex flex-col gap-4 rounded-xl border border-zinc-800 p-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Instrumento">
            <select
              className={inputClass}
              value={product}
              onChange={(e) => {
                setStopText(null);
                save({ ...saved, product: e.target.value });
              }}
            >
              {RISK_PRODUCTS.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Riesgo (USD)">
            <input
              className={inputClass}
              inputMode="decimal"
              autoComplete="off"
              value={riskText}
              onChange={(e) => setRiskText(e.target.value)}
            />
          </Field>
          <Field label="SL (puntos)">
            <input
              className={inputClass}
              inputMode="decimal"
              autoComplete="off"
              value={shownStop}
              onChange={(e) => setStopText(e.target.value)}
            />
          </Field>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div aria-live="polite" className="flex flex-col gap-1">
            {result && risk ? (
              <>
                <span
                  className={`text-3xl font-semibold tabular-nums ${result.contracts > 0 ? "text-emerald-400" : "text-amber-400"}`}
                >
                  {contractsLabel(result.contracts)}
                </span>
                <span className="text-sm text-zinc-400">
                  {result.contracts > 0
                    ? `Arriesgás ${usd(result.used)}${risk - result.used >= 0.005 ? `, te sobran ${usd(risk - result.used)}` : ""}. Cada contrato arriesga ${usd(result.perContract)}.`
                    : `No alcanza: un solo contrato arriesga ${usd(result.perContract)}.`}
                </span>
              </>
            ) : (
              <span className="text-sm text-zinc-500">
                Poné un riesgo y un SL mayores a cero para ver los contratos.
              </span>
            )}
          </div>
          {risk && stop && !inTable && (
            <button
              type="button"
              onClick={() =>
                save({
                  ...saved,
                  risks: addSorted(risks, risk),
                  stops: { ...saved.stops, [product]: addSorted(stops, stop) },
                })
              }
              className="rounded-md border border-zinc-700 px-3 py-2 text-sm hover:bg-zinc-900"
            >
              Agregar a la tabla
            </button>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <div className="overflow-x-auto rounded-lg border border-zinc-800">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900 text-zinc-400">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  Riesgo (USD)
                </th>
                {stops.map((s) => (
                  <th key={s} scope="col" className="px-3 py-2 text-left font-medium">
                    <span className="flex items-center gap-1 whitespace-nowrap">
                      SL {num.format(s)}
                      {stops.length > 1 && (
                        <RemoveButton
                          label={`Quitar SL de ${num.format(s)} puntos`}
                          onClick={() => setStops(stops.filter((x) => x !== s))}
                        />
                      )}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {risks.map((r) => (
                <tr key={r}>
                  <th scope="row" className="px-3 py-2 text-left font-normal">
                    <span className="flex items-center gap-1 tabular-nums">
                      {num.format(r)}
                      {risks.length > 1 && (
                        <RemoveButton
                          label={`Quitar riesgo de ${usd(r)}`}
                          onClick={() => save({ ...saved, risks: risks.filter((x) => x !== r) })}
                        />
                      )}
                    </span>
                  </th>
                  {stops.map((s) => {
                    const { contracts } = sizePosition(product, r, s);
                    return (
                      <td
                        key={s}
                        className={`px-3 py-2 font-medium tabular-nums ${contracts === 0 ? "text-zinc-600" : ""}`}
                      >
                        {num.format(contracts)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
          <span>SL en puntos. Redondea para abajo. No incluye comisiones ni deslizamiento.</span>
          <button
            type="button"
            onClick={() =>
              save({
                ...saved,
                risks: DEFAULTS.risks,
                stops: { ...saved.stops, [product]: DEFAULTS.stops[product] },
              })
            }
            className="py-1 text-sky-400"
          >
            Volver a la tabla original
          </button>
        </div>
      </section>
    </>
  );
}
