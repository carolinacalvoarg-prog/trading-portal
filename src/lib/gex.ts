/**
 * Muros de opciones (exposición gamma, GEX) a partir de la cadena de QQQ.
 * Funciones puras. Supuesto habitual: los dealers están comprados en calls y
 * vendidos en puts, así que la gamma de calls suma y la de puts resta.
 */

export type OptionRow = {
  type: "call" | "put";
  strike: number;
  /** YYYY-MM-DD */
  expiry: string;
  openInterest: number;
  bid?: number;
  ask?: number;
  /** ISO de la última cotización. */
  quoteTime?: string;
  iv?: number;
};

export type StrikeGex = { strike: number; call: number; put: number; net: number };

export type Walls = {
  spot: number;
  /** Strike con la gamma neta más positiva, en el precio o arriba. */
  callWall: number | null;
  /** Strike con la gamma neta más negativa, en el precio o abajo. */
  putWall: number | null;
  /** Precio donde la gamma total cambia de signo (el más cercano al actual). */
  flip: number | null;
  secondary: number[];
  /** USD que los dealers tienen que cubrir por cada 1% de movimiento. */
  total: number;
  profile: StrikeGex[];
  expiries: string[];
  /** Contratos (series) usados en el cálculo. */
  used: number;
  /** Porción del interés abierto que se pudo usar (0 a 1). */
  coverage: number;
};

const YEAR_MS = 365 * 24 * 3600 * 1000;
/** Cerca del cierre la gamma tiende a infinito: se frena en media hora. */
const MIN_YEARS = 1800e3 / YEAR_MS;
const CONTRACT_SIZE = 100;

const pdf = (x: number) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);

/** Normal acumulada (Abramowitz y Stegun 26.2.17, error < 1e-7). */
function cdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const poly =
    t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const tail = pdf(x) * poly;
  return x >= 0 ? 1 - tail : tail;
}

const d1 = (s: number, k: number, iv: number, t: number) =>
  (Math.log(s / k) + (iv * iv * t) / 2) / (iv * Math.sqrt(t));

export function gamma(s: number, k: number, iv: number, t: number): number {
  return pdf(d1(s, k, iv, t)) / (s * iv * Math.sqrt(t));
}

export function optionPrice(type: "call" | "put", s: number, k: number, iv: number, t: number) {
  const a = d1(s, k, iv, t);
  const b = a - iv * Math.sqrt(t);
  return type === "call" ? s * cdf(a) - k * cdf(b) : k * cdf(-b) - s * cdf(-a);
}

/** Volatilidad implícita por bisección, o null si el precio no es posible. */
export function impliedVol(type: "call" | "put", price: number, s: number, k: number, t: number) {
  let lo = 0.01;
  let hi = 5;
  if (price <= optionPrice(type, s, k, lo, t) || price >= optionPrice(type, s, k, hi, t)) return null;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (optionPrice(type, s, k, mid, t) < price) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const NY_PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

function nyParts(d: Date) {
  const p = Object.fromEntries(NY_PARTS.formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

export const nyDay = (d: Date) => nyParts(d).day;

/** Las 16:00 de Nueva York de ese día, en milisegundos UTC. */
export function expiryClose(day: string): number {
  const guess = Date.parse(`${day}T20:00:00Z`); // 16:00 en verano, 15:00 en invierno
  return guess + (16 - nyParts(new Date(guess)).hour) * 3600e3;
}

/** Los 6 vencimientos más cercanos y el mensual siguiente (tercer viernes o el hábil previo). */
export function pickExpiries(all: string[], now: Date): string[] {
  const live = [...new Set(all)].sort().filter((d) => expiryClose(d) > now.getTime());
  const near = live.slice(0, 6);
  const last = near.at(-1);
  if (!last) return [];
  const [year, month] = last.split("-").map(Number);
  for (const offset of [0, 1]) {
    const first = new Date(Date.UTC(year, month - 1 + offset, 1));
    const thirdFriday = 15 + ((5 - first.getUTCDay() + 7) % 7);
    const day = new Date(first.getTime() + (thirdFriday - 1) * 86400e3).toISOString().slice(0, 10);
    if (day <= last) continue;
    const monthly = live.filter((d) => d <= day).at(-1);
    return monthly && monthly > last ? [...near, monthly] : near;
  }
  return near;
}

const mid = (o?: OptionRow) =>
  o?.bid && o.ask && o.ask >= o.bid ? (o.bid + o.ask) / 2 : null;

type Node = { strike: number; closeMs: number; iv: number; call: number; put: number };

/** Una volatilidad por strike y vencimiento, tomada de la opción fuera del dinero. */
function buildNodes(rows: OptionRow[], spot: number): Node[] {
  const byExpiry = new Map<string, Map<number, { call?: OptionRow; put?: OptionRow }>>();
  for (const r of rows) {
    const strikes = byExpiry.get(r.expiry) ?? new Map();
    byExpiry.set(r.expiry, strikes);
    strikes.set(r.strike, { ...strikes.get(r.strike), [r.type]: r });
  }

  const nodes: Node[] = [];
  for (const [expiry, strikes] of byExpiry) {
    const closeMs = expiryClose(expiry);

    // Las cotizaciones pueden ser viejas (ej. antes de la apertura). La paridad
    // call-put da el precio de QQQ que corresponde a esas mismas cotizaciones.
    let quoted = spot;
    let best = Infinity;
    for (const [k, { call, put }] of strikes) {
      const c = mid(call);
      const p = mid(put);
      if (c != null && p != null && Math.abs(c - p) < best) {
        best = Math.abs(c - p);
        quoted = k + c - p;
      }
    }

    const ivs: { strike: number; iv: number }[] = [];
    for (const [strike, pair] of strikes) {
      const otm = strike >= quoted ? pair.call : pair.put;
      if (!otm) continue;
      let iv = otm.iv && otm.iv > 0 ? otm.iv : null;
      const price = mid(otm);
      if (!iv && price != null && otm.quoteTime) {
        const t = Math.max((closeMs - Date.parse(otm.quoteTime)) / YEAR_MS, MIN_YEARS);
        iv = impliedVol(otm.type, price, quoted, strike, t);
      }
      if (iv) ivs.push({ strike, iv });
    }

    for (const [strike, { call, put }] of strikes) {
      let near: { strike: number; iv: number } | null = null;
      for (const x of ivs) {
        if (!near || Math.abs(x.strike - strike) < Math.abs(near.strike - strike)) near = x;
      }
      // Sin volatilidad propia ni de un strike cercano, no se inventa.
      if (!near || Math.abs(near.strike - strike) > spot * 0.02) continue;
      nodes.push({
        strike,
        closeMs,
        iv: near.iv,
        call: call?.openInterest ?? 0,
        put: put?.openInterest ?? 0,
      });
    }
  }
  return nodes;
}

export function computeWalls(rows: OptionRow[], spot: number, now: Date): Walls {
  const nodes = buildNodes(rows, spot);
  const years = (n: Node) => Math.max((n.closeMs - now.getTime()) / YEAR_MS, MIN_YEARS);
  /** USD por 1% de movimiento por contrato abierto. */
  const unit = (n: Node, s: number) =>
    gamma(s, n.strike, n.iv, years(n)) * CONTRACT_SIZE * s * s * 0.01;
  const totalAt = (s: number) => nodes.reduce((sum, n) => sum + (n.call - n.put) * unit(n, s), 0);

  const byStrike = new Map<number, StrikeGex>();
  for (const n of nodes) {
    const g = byStrike.get(n.strike) ?? { strike: n.strike, call: 0, put: 0, net: 0 };
    const u = unit(n, spot);
    g.call += n.call * u;
    g.put += n.put * u;
    g.net = g.call - g.put;
    byStrike.set(n.strike, g);
  }
  const profile = [...byStrike.values()].sort((a, b) => a.strike - b.strike);

  /** El strike con más gamma neta de ese signo (1: calls, -1: puts). */
  const top = (list: StrikeGex[], sign: 1 | -1) =>
    list.reduce<StrikeGex | null>(
      (best, x) => (x.net * sign > (best ? best.net * sign : 0) ? x : best),
      null,
    )?.strike ?? null;
  const callWall = top(profile.filter((p) => p.strike >= spot), 1);
  const putWall = top(profile.filter((p) => p.strike <= spot), -1);

  // Cambio de régimen: se recalcula la gamma total moviendo el precio hasta 8%.
  let flip: number | null = null;
  const step = spot * 0.0005;
  let prev = { s: spot * 0.92, g: totalAt(spot * 0.92) };
  for (let i = 1; i <= 320; i++) {
    const s = spot * 0.92 + i * step;
    const g = totalAt(s);
    if (prev.g !== 0 && prev.g < 0 !== g < 0) {
      const x = prev.s + (step * prev.g) / (prev.g - g);
      if (flip == null || Math.abs(x - spot) < Math.abs(flip - spot)) flip = x;
    }
    prev = { s, g };
  }

  const secondary = profile
    .filter((p) => p.strike !== callWall && p.strike !== putWall && p.net !== 0)
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net))
    .slice(0, 4)
    .map((p) => p.strike)
    .sort((a, b) => a - b);

  const allOi = rows.reduce((s, r) => s + r.openInterest, 0);
  const usedOi = nodes.reduce((s, n) => s + n.call + n.put, 0);
  return {
    spot,
    callWall,
    putWall,
    flip,
    secondary,
    total: profile.reduce((s, p) => s + p.net, 0),
    profile,
    expiries: [...new Set(rows.map((r) => r.expiry))].sort(),
    used: nodes.reduce((n, x) => n + (x.call > 0 ? 1 : 0) + (x.put > 0 ? 1 : 0), 0),
    coverage: allOi > 0 ? usedOi / allOi : 0,
  };
}
