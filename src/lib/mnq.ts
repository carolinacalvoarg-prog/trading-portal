/**
 * Relación entre MNQ y QQQ, para pasar los niveles de uno a otro. Alpaca no
 * tiene futuros, así que sale de Yahoo Finance (acceso no oficial, puede fallar).
 */

export type Ratio = { value: number; time: string };

type Chart = {
  meta: { regularMarketPrice?: number; regularMarketTime?: number };
  timestamp?: number[];
  indicators: { quote: { close?: (number | null)[] }[] };
};

async function chart(symbol: string, params: Record<string, string>): Promise<Chart> {
  const res = await fetch(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?${new URLSearchParams(params)}`,
    { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8_000) },
  );
  if (!res.ok) throw new Error(`Yahoo respondió ${res.status} para ${symbol}`);
  const data = ((await res.json()) as { chart: { result?: Chart[] | null } }).chart.result?.[0];
  if (!data) throw new Error(`Yahoo no devolvió datos de ${symbol}`);
  return data;
}

/**
 * De MNQ, Yahoo da solo el último precio, con demora pero con su hora. Se lo
 * compara con la vela de 1 minuto de QQQ de ese mismo momento (hasta 5 min antes).
 */
export function ratioAt(mnq: Chart["meta"], qqq: Pick<Chart, "timestamp" | "indicators">): Ratio | null {
  const { regularMarketPrice: price, regularMarketTime: at } = mnq;
  if (!price || !at) return null;
  const closes = qqq.indicators.quote[0]?.close ?? [];
  let best: { t: number; close: number } | null = null;
  qqq.timestamp?.forEach((t, i) => {
    const close = closes[i];
    if (close && t <= at && at - t <= 300 && (!best || t > best.t)) best = { t, close };
  });
  const bar = best as { t: number; close: number } | null;
  return bar && { value: price / bar.close, time: new Date(at * 1000).toISOString() };
}

/** null si QQQ no operaba a la hora del precio de MNQ (de noche o fin de semana). */
export async function fetchRatio(): Promise<Ratio | null> {
  const [mnq, qqq] = await Promise.all([
    chart("MNQ=F", { interval: "1d", range: "1mo" }),
    chart("QQQ", { interval: "1m", range: "5d", includePrePost: "true" }),
  ]);
  const ratio = ratioAt(mnq.meta, qqq);
  if (ratio && !isPlausibleRatio(ratio.value)) {
    throw new Error(`Relación MNQ/QQQ fuera de rango: ${ratio.value}`);
  }
  return ratio;
}

/** Hoy ronda 41. El margen amplio solo frena errores de tipeo o datos rotos. */
export const isPlausibleRatio = (r: number) => r > 35 && r < 50;

export const RATIO_COOKIE = "mnq-qqq";

export function parseRatioCookie(raw: string | undefined): Ratio | null {
  try {
    const v = JSON.parse(raw ?? "null") as Ratio | null;
    return v && isPlausibleRatio(v.value) && !Number.isNaN(Date.parse(v.time)) ? v : null;
  } catch {
    return null;
  }
}
