/** Cálculo de contratos por riesgo. Funciones puras (sin Supabase). */
import { POINT_VALUE } from "./tradovate";

export type RiskProduct = {
  code: string;
  name: string;
  /** SL en puntos con los que arranca la tabla. */
  stops: number[];
};

export const RISK_PRODUCTS: RiskProduct[] = [
  { code: "MNQ", name: "Micro Nasdaq", stops: [25, 50] },
  { code: "NQ", name: "Nasdaq", stops: [25, 50] },
  { code: "MES", name: "Micro S&P 500", stops: [5, 10] },
  { code: "ES", name: "S&P 500", stops: [5, 10] },
  { code: "MYM", name: "Micro Dow Jones", stops: [50, 100] },
  { code: "YM", name: "Dow Jones", stops: [50, 100] },
  { code: "MGC", name: "Micro Oro", stops: [5, 10] },
  { code: "GC", name: "Oro", stops: [5, 10] },
];

export const DEFAULT_RISKS = [200, 300, 500, 600, 1000];

export type Sizing = {
  contracts: number;
  /** USD que arriesga un contrato con ese SL. */
  perContract: number;
  /** USD que se arriesgan con los contratos enteros. */
  used: number;
};

/** Contratos enteros que entran en el riesgo, siempre redondeando para abajo. */
export function sizePosition(product: string, risk: number, stop: number): Sizing {
  const perContract = stop * POINT_VALUE[product];
  // El épsilon evita perder un contrato por decimales (ej. 0,3 / 0,1).
  const contracts = Math.floor(risk / perContract + 1e-9);
  return { contracts, perContract, used: contracts * perContract };
}

/** Lee un número positivo en formato argentino o inglés: "1.000", "12,5", "12.5". */
export function parseAmount(raw: string): number | null {
  let s = raw.replace(/[\s$]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return n > 0 && Number.isFinite(n) ? n : null;
}

/** El NQ se mueve de a 0,25 puntos. */
export const TICKS_PER_POINT_NQ = 4;
