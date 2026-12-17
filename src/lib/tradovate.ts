/**
 * Import del CSV "Orders" de Tradovate y armado de trades.
 * Funciones puras (sin Supabase) para poder probarlas aparte.
 */

/** Valor en USD de 1 punto por contrato. */
export const POINT_VALUE: Record<string, number> = {
  NQ: 20,
  MNQ: 2,
  ES: 50,
  MES: 5,
  YM: 5,
  MYM: 0.5,
  RTY: 50,
  M2K: 5,
  GC: 100,
  MGC: 10,
  CL: 1000,
  MCL: 100,
  SI: 5000,
  SIL: 1000,
};

export type Fill = {
  account_number: string;
  order_id: string;
  side: "buy" | "sell";
  contract: string;
  product: string;
  qty: number;
  price: number;
  filled_at: string; // ISO UTC
  order_type: string | null;
};

export type Trade = {
  trade_key: string;
  contract: string;
  product: string;
  direction: "long" | "short";
  qty: number;
  entry_price: number;
  exit_price: number;
  opened_at: string;
  closed_at: string;
  points: number;
  pnl: number;
  fills_count: number;
};

/** Parser CSV mínimo con comillas ("105,212.00"). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  return rows;
}

/** Convierte "MM/DD/YYYY HH:mm:ss" en la zona horaria dada a ISO UTC. */
export function zonedToUtc(value: string, timeZone: string): string | null {
  const m = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const [, mo, d, y, h, mi, s] = m.map(Number);
  const asUtc = Date.UTC(y, mo - 1, d, h, mi, s || 0);
  // Diferencia entre la hora "de pared" de la zona y UTC en ese instante.
  const offset = (t: number) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(new Date(t));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    return (
      Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) - t
    );
  };
  let t = asUtc - offset(asUtc);
  t = asUtc - offset(t); // segunda pasada por cambios de horario
  return new Date(t).toISOString();
}

export type ParseResult = { fills: Fill[]; skipped: number; error?: string };

const REQUIRED = ["Account", "Order ID", "B/S", "Contract", "Product", "Status", "Fill Time"];

/** Lee el CSV de órdenes y devuelve solo las ejecutadas. */
export function parseOrders(text: string, timeZone: string): ParseResult {
  const rows = parseCsv(text);
  if (rows.length === 0 || (rows.length === 1 && rows[0].length === 1)) {
    // Tradovate a veces exporta un archivo que solo dice "undefined" (falla del export).
    return {
      fills: [],
      skipped: 0,
      error:
        "El archivo no tiene datos: la exportación de Tradovate falló. Volvé a exportar con un rango de fechas más corto.",
    };
  }
  const header = rows[0].map((h) => h.trim());
  const missing = REQUIRED.filter((h) => !header.includes(h));
  if (missing.length) {
    return {
      fills: [],
      skipped: 0,
      error: `No parece el CSV de Orders de Tradovate (faltan columnas: ${missing.join(", ")}).`,
    };
  }
  const col = (r: string[], name: string) => (r[header.indexOf(name)] ?? "").trim();
  const firstOf = (r: string[], names: string[]) => {
    for (const n of names) {
      const v = header.includes(n) ? col(r, n) : "";
      if (v !== "") return v;
    }
    return "";
  };
  const number = (v: string) => Number(v.replace(/,/g, ""));

  const fills: Fill[] = [];
  let skipped = 0;
  for (const r of rows.slice(1)) {
    if (col(r, "Status").toLowerCase() !== "filled") {
      skipped++;
      continue;
    }
    const qty = number(firstOf(r, ["filledQty", "Filled Qty", "Quantity"]));
    const price = number(firstOf(r, ["avgPrice", "Avg Fill Price"]));
    const filledAt = zonedToUtc(col(r, "Fill Time") || col(r, "Timestamp"), timeZone);
    const bs = col(r, "B/S").toLowerCase();
    if (!(qty > 0) || !Number.isFinite(price) || !filledAt || (bs !== "buy" && bs !== "sell")) {
      skipped++;
      continue;
    }
    fills.push({
      account_number: col(r, "Account"),
      order_id: col(r, "Order ID") || col(r, "orderId"),
      side: bs,
      contract: col(r, "Contract"),
      product: col(r, "Product"),
      qty,
      price,
      filled_at: filledAt,
      order_type: header.includes("Type") ? col(r, "Type") || null : null,
    });
  }
  return { fills, skipped };
}

type Leg = { side: "buy" | "sell"; qty: number; price: number; at: string };

/**
 * Arma trades de un mismo contrato y cuenta: un trade va desde posición 0 hasta
 * volver a 0. Si una orden da vuelta la posición, se parte en cierre + apertura.
 * Devuelve también la posición abierta que quede al final (no se guarda como trade).
 */
export function buildTrades(
  fills: Pick<Fill, "order_id" | "side" | "contract" | "product" | "qty" | "price" | "filled_at">[],
): { trades: Trade[]; openQty: Record<string, number> } {
  const sorted = [...fills].sort(
    (a, b) => a.filled_at.localeCompare(b.filled_at) || a.order_id.localeCompare(b.order_id),
  );
  const trades: Trade[] = [];
  const openQty: Record<string, number> = {};
  const state = new Map<string, { pos: number; legs: Leg[]; key: string; maxQty: number; product: string }>();

  for (const f of sorted) {
    let s = state.get(f.contract);
    let remaining = f.qty;
    const sign = f.side === "buy" ? 1 : -1;
    while (remaining > 0) {
      if (!s || s.pos === 0) {
        // Clave estable: el Order ID de la primera ejecución (no depende de la zona horaria).
        const key = remaining === f.qty ? f.order_id : `${f.order_id}:vuelta`;
        s = { pos: 0, legs: [], key, maxQty: 0, product: f.product };
        state.set(f.contract, s);
      }
      const closing = s.pos !== 0 && Math.sign(s.pos) !== sign;
      const take = closing ? Math.min(remaining, Math.abs(s.pos)) : remaining;
      s.legs.push({ side: f.side, qty: take, price: f.price, at: f.filled_at });
      s.pos += sign * take;
      s.maxQty = Math.max(s.maxQty, Math.abs(s.pos));
      remaining -= take;
      if (s.pos === 0) {
        trades.push(toTrade(f.contract, s.product, s.key, s.legs, s.maxQty));
        state.delete(f.contract);
        s = undefined;
      }
    }
  }
  for (const [contract, s] of state) if (s.pos !== 0) openQty[contract] = s.pos;
  return { trades, openQty };
}

function toTrade(contract: string, product: string, key: string, legs: Leg[], maxQty: number): Trade {
  const direction = legs[0].side === "buy" ? "long" : "short";
  const entrySide = legs[0].side;
  const avg = (side: "buy" | "sell") => {
    const ls = legs.filter((l) => l.side === side);
    const q = ls.reduce((a, l) => a + l.qty, 0);
    return { q, px: ls.reduce((a, l) => a + l.qty * l.price, 0) / q };
  };
  const entry = avg(entrySide);
  const exit = avg(entrySide === "buy" ? "sell" : "buy");
  const sells = legs.filter((l) => l.side === "sell").reduce((a, l) => a + l.qty * l.price, 0);
  const buys = legs.filter((l) => l.side === "buy").reduce((a, l) => a + l.qty * l.price, 0);
  const totalPoints = sells - buys; // puntos × contratos
  const pv = POINT_VALUE[product] ?? 1;
  return {
    trade_key: key,
    contract,
    product,
    direction,
    qty: maxQty,
    entry_price: round(entry.px, 6),
    exit_price: round(exit.px, 6),
    opened_at: legs[0].at,
    closed_at: legs[legs.length - 1].at,
    points: round(totalPoints / entry.q, 6),
    pnl: round(totalPoints * pv, 2),
    fills_count: legs.length,
  };
}

function round(n: number, d: number) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}
