/**
 * Catálogo de instrumentos y las monedas cuyas noticias los mueven.
 * El calendario (paso 2) filtra los eventos de ForexFactory por estas monedas.
 */
export type Instrument = {
  code: string;
  name: string;
  currencies: string[];
};

export const INSTRUMENTS: Instrument[] = [
  { code: "NQ", name: "Nasdaq 100 (futuro)", currencies: ["USD"] },
  { code: "YM", name: "Dow Jones (futuro)", currencies: ["USD"] },
  { code: "ES", name: "S&P 500 (futuro)", currencies: ["USD"] },
  { code: "GC", name: "Oro (futuro)", currencies: ["USD"] },
  { code: "CL", name: "Petróleo WTI (futuro)", currencies: ["USD"] },
  { code: "6E", name: "Euro (futuro)", currencies: ["EUR", "USD"] },
  { code: "FDAX", name: "DAX (futuro)", currencies: ["EUR"] },
];

export const DEFAULT_INSTRUMENTS = ["NQ", "YM", "ES", "GC"];

export function currenciesFor(codes: string[]): string[] {
  const set = new Set<string>();
  for (const i of INSTRUMENTS) {
    if (codes.includes(i.code)) i.currencies.forEach((c) => set.add(c));
  }
  return [...set];
}
