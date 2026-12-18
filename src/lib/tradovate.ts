/**
 * Import de órdenes (Tradovate "Orders" CSV o lista de órdenes de Volumetrica) y armado de trades.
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

/** Parser CSV mínimo con comillas ("105,212.00"). El separador puede ser coma, punto y coma o tab. */
export function parseCsv(text: string, delimiter = ","): string[][] {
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
    else if (c === delimiter) {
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
  const m = value
    .trim()
    .replace(",", " ")
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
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

export type ParseResult = {
  fills: Fill[];
  skipped: number;
  format?: "tradovate" | "volumetrica";
  error?: string;
};

const TRADOVATE_REQUIRED = ["Account", "Order ID", "B/S", "Contract", "Product", "Status", "Fill Time"];

// Volumetrica (NYS Markets y otras): columnas en español o inglés.
const VOLUMETRICA = {
  id: ["#", "ID", "Id"],
  symbol: ["Símbolo", "Simbolo", "Symbol"],
  time: ["Hora de ejecución", "Hora de ejecucion", "Execution Time", "Fill Time"],
  status: ["Estado", "Status"],
  price: ["Precio de ejecución", "Precio de ejecucion", "Execution Price", "Fill Price"],
  qty: ["Cant. ejecutada", "Executed Qty", "Filled Qty"],
  type: ["Tipo de orden", "Order Type", "Type"],
};
const FILLED = ["filled", "ejecutado", "ejecutada", "executed"];

const number = (v: string) => Number(v.replace(/[,\s]/g, ""));

/** "/MNQH27:XCME" → contrato "MNQH27", producto "MNQ". */
export function splitSymbol(raw: string): { contract: string; product: string } {
  const contract = raw.trim().replace(/^\//, "").replace(/:.*$/, "");
  const m = contract.match(/^([A-Z0-9]+?)[FGHJKMNQUVXZ]\d{1,2}$/);
  return { contract, product: m ? m[1] : contract };
}

function detectDelimiter(text: string): string {
  const head = text.split(/\r?\n/).slice(0, 10).join("\n");
  if (head.includes("\t")) return "\t";
  return head.split(";").length > head.split(",").length ? ";" : ",";
}

/**
 * Lee órdenes ejecutadas. Detecta el formato (Tradovate o Volumetrica) y el separador
 * (coma, punto y coma o tab, para tablas pegadas desde la web).
 */
export function parseOrders(text: string, timeZone: string): ParseResult {
  const rows = parseCsv(text, detectDelimiter(text));
  if (rows.length === 0 || (rows.length === 1 && rows[0].length === 1)) {
    // Tradovate a veces exporta un archivo que solo dice "undefined" (falla del export).
    return {
      fills: [],
      skipped: 0,
      error:
        "El archivo no tiene datos: la exportación falló. Volvé a exportar con un rango de fechas más corto.",
    };
  }

  // La fila de títulos puede no ser la primera (ej. "Lista de órdenes" arriba).
  const clean = (r: string[]) => r.map((h) => h.trim());
  const isTradovate = (h: string[]) => TRADOVATE_REQUIRED.every((c) => h.includes(c));
  const headerIdx = rows.slice(0, 10).findIndex((r) => {
    const h = clean(r);
    return isTradovate(h) || VOLUMETRICA.symbol.some((c) => h.includes(c));
  });
  if (headerIdx === -1) {
    return {
      fills: [],
      skipped: 0,
      error:
        "No reconozco el formato. Subí el CSV de Orders de Tradovate o pegá la lista de órdenes de Volumetrica con sus títulos.",
    };
  }
  const header = clean(rows[headerIdx]);
  const body = rows.slice(headerIdx + 1);
  return isTradovate(header)
    ? parseTradovate(header, body, timeZone)
    : parseVolumetrica(header, body, timeZone);
}

function parseTradovate(header: string[], body: string[][], timeZone: string): ParseResult {
  const col = (r: string[], name: string) => (r[header.indexOf(name)] ?? "").trim();
  const firstOf = (r: string[], names: string[]) => {
    for (const n of names) {
      const v = header.includes(n) ? col(r, n) : "";
      if (v !== "") return v;
    }
    return "";
  };

  const fills: Fill[] = [];
  let skipped = 0;
  for (const r of body) {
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
  return { fills, skipped, format: "tradovate" };
}

function parseVolumetrica(header: string[], body: string[][], timeZone: string): ParseResult {
  const idx = (names: string[]) => header.findIndex((h) => names.includes(h));
  const at = {
    id: idx(VOLUMETRICA.id),
    symbol: idx(VOLUMETRICA.symbol),
    time: idx(VOLUMETRICA.time),
    status: idx(VOLUMETRICA.status),
    price: idx(VOLUMETRICA.price),
    qty: idx(VOLUMETRICA.qty),
    type: idx(VOLUMETRICA.type),
  };
  if ([at.id, at.symbol, at.time, at.status, at.price, at.qty].includes(-1)) {
    return {
      fills: [],
      skipped: 0,
      error:
        "A la lista de Volumetrica le faltan columnas (#, Símbolo, Hora de ejecución, Estado, Precio de ejecución o Cant. ejecutada).",
    };
  }
  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");

  const fills: Fill[] = [];
  let skipped = 0;
  for (const r of body) {
    if (!FILLED.includes(get(r, at.status).toLowerCase())) {
      skipped++;
      continue;
    }
    const signed = number(get(r, at.qty));
    const price = number(get(r, at.price));
    const filledAt = zonedToUtc(get(r, at.time), timeZone);
    const id = get(r, at.id);
    if (!signed || !Number.isFinite(signed) || !(price > 0) || !filledAt || !id) {
      skipped++;
      continue;
    }
    const { contract, product } = splitSymbol(get(r, at.symbol));
    fills.push({
      account_number: "", // la lista no trae la cuenta: se elige al importar
      order_id: id,
      side: signed > 0 ? "buy" : "sell",
      contract,
      product,
      qty: Math.abs(signed),
      price,
      filled_at: filledAt,
      order_type: get(r, at.type) || null,
    });
  }
  return { fills, skipped, format: "volumetrica" };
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

/**
 * Tabla de trades cerrados (Wall Street Funded y plataformas parecidas), pegada desde la web.
 * Cada trade empieza con un Ticket (UUID); la dirección suele venir en otra línea y la tabla
 * puede repetir títulos o traer texto de paginación, así que se lee por tokens.
 */
export function looksLikeClosedTrades(text: string): boolean {
  const head = text.slice(0, 2000);
  return /Ticket/i.test(head) && /(Direcci[oó]n|Direction)/i.test(head) && /(Hora de apertura|Open Time)/i.test(head);
}

/** "17-12-2026, 15:45:49" (día-mes-año) → ISO UTC. */
function dmyToUtc(value: string, timeZone: string): string | null {
  const m = value.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?)$/);
  if (!m) return null;
  return zonedToUtc(`${m[2]}/${m[1]}/${m[3]} ${m[4]}`, timeZone);
}

const UUID_ANY = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const DMY_TIME = /(\d{1,2}[-/.]\d{1,2}[-/.]\d{4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?)/g;
const NUM = /[+-]?\s*\$?\s*-?[\d,]*\.?\d+/g;

function cleanNumber(raw: string): number {
  return number(raw.replace(/[\s$]/g, ""));
}

/**
 * Tabla de trades cerrados (Wall Street Funded y similares). No depende del
 * separador: el navegador puede pegar tabs, espacios o una celda por línea.
 * Cada trade empieza en su ticket (UUID) y termina antes del siguiente.
 */
export function parseClosedTrades(
  text: string,
  timeZone: string,
): { trades: Trade[]; skipped: number; error?: string } {
  const starts = [...text.matchAll(UUID_ANY)].map((m) => ({ id: m[0], at: m.index ?? 0 }));
  const trades: Trade[] = [];
  let skipped = 0;
  starts.forEach((start, n) => {
    let chunk = text.slice(start.at + start.id.length, n + 1 < starts.length ? starts[n + 1].at : text.length);
    // Cortar lo que viene después del trade (paginación, encabezados repetidos).
    chunk = chunk.split(/\n\s*(?:Anterior|Siguiente|Previous|Next|Ticket)\b/i)[0];
    const sym = chunk.match(/^\s*([A-Z0-9/:.]+)/i);
    const dir = chunk.match(/\b(BUY|SELL|LONG|SHORT|COMPRA|VENTA)\b/i);
    const dates = [...chunk.matchAll(DMY_TIME)];
    if (!sym || !dir || dates.length < 2) {
      skipped++;
      return;
    }
    const opened = dmyToUtc(`${dates[0][1]} ${dates[0][2]}`, timeZone);
    const closed = dmyToUtc(`${dates[1][1]} ${dates[1][2]}`, timeZone);
    const afterOpen = chunk.slice((dates[0].index ?? 0) + dates[0][0].length, dates[1].index);
    const afterClose = chunk.slice((dates[1].index ?? 0) + dates[1][0].length);
    const entry = cleanNumber(afterOpen.match(NUM)?.[0] ?? "");
    const closeNums = afterClose
      // La duración ("4m 13s", "1h 2m") no es un número de la tabla.
      .replace(/\b\d+\s*[hms]\b/gi, " ")
      .match(NUM) ?? [];
    // Precio de cierre, lotes, comisiones, P&L
    const exit = cleanNumber(closeNums[0] ?? "");
    const tail = closeNums.slice(-3);
    const qty = cleanNumber(tail[0] ?? "");
    const fees = Math.abs(cleanNumber(tail[1] ?? "0")) || 0;
    const pnl = cleanNumber(tail[2] ?? "") - fees;
    const d = dir[1].toUpperCase();
    const direction = d === "BUY" || d === "LONG" || d === "COMPRA" ? "long" : "short";
    if (closeNums.length < 4 || !opened || !closed || !(entry > 0) || !(exit > 0) || !(qty > 0) || !Number.isFinite(pnl)) {
      skipped++;
      return;
    }
    const { contract, product } = splitSymbol(sym[1]);
    const points = direction === "long" ? exit - entry : entry - exit;
    trades.push({
      trade_key: `t:${start.id.toLowerCase()}`,
      contract,
      product,
      direction,
      qty,
      entry_price: round(entry, 6),
      exit_price: round(exit, 6),
      opened_at: opened,
      closed_at: closed,
      points: round(points, 6),
      pnl: round(pnl, 2),
      fills_count: 2,
    });
  });
  if (trades.length === 0) {
    return {
      trades,
      skipped,
      error:
        starts.length === 0
          ? "No encontré tickets en el texto pegado. Copiá la tabla completa, desde el encabezado Ticket."
          : `Encontré ${starts.length} tickets pero no pude leer sus columnas. Mandame el texto tal cual lo pegaste.`,
    };
  }
  return { trades, skipped };
}

/** CSV "trades_list" de Volumetrica (NYS Markets): un trade cerrado por fila. */
export function looksLikeTradeList(text: string): boolean {
  const head = text.split(/\r?\n/, 1)[0] ?? "";
  return /Entry Date/i.test(head) && /Exit Date/i.test(head) && /Net P\/?L/i.test(head);
}

/** "2026-12-15 16:37:26" (año-mes-día) → ISO UTC. */
function ymdToUtc(value: string, timeZone: string): string | null {
  const m = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}:\d{2}(?::\d{2})?)/);
  if (!m) return null;
  return zonedToUtc(`${m[2]}/${m[3]}/${m[1]} ${m[4]}`, timeZone);
}

/**
 * Lee el CSV de trades de Volumetrica. Las horas vienen en UTC (verificado contra la tabla
 * de órdenes de la web), así que no usa la zona horaria del formulario.
 * El P&L guardado es el neto (con comisiones).
 */
export function parseTradeList(text: string): {
  trades: (Trade & { account_number: string })[];
  skipped: number;
  error?: string;
} {
  const rows = parseCsv(text.replace(/^\uFEFF/, ""), detectDelimiter(text));
  const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name.toLowerCase());
  const c = {
    account: col("Account"),
    symbol: col("Symbol"),
    contract: col("Contract"),
    entryAt: col("Entry Date"),
    entryPx: col("Entry Price"),
    exitAt: col("Exit Date"),
    exitPx: col("Exit Price"),
    side: col("Side"),
    qty: col("Quantity"),
    net: header.findIndex((h) => /^net p\/?l$/.test(h)),
    gross: header.findIndex((h) => /^gross p\/?l$/.test(h)),
  };
  if ([c.entryAt, c.entryPx, c.exitAt, c.exitPx, c.side, c.qty].some((i) => i < 0) || (c.net < 0 && c.gross < 0)) {
    return { trades: [], skipped: 0, error: "Al CSV de trades le faltan columnas (Entry Date, Exit Date, Side, Quantity, Net P/L)." };
  }
  const trades: (Trade & { account_number: string })[] = [];
  let skipped = 0;
  for (const r of rows.slice(1)) {
    if (r.every((v) => v.trim() === "")) continue;
    const side = (r[c.side] ?? "").trim().toUpperCase();
    const direction = side === "BUY" || side === "LONG" ? "long" : side === "SELL" || side === "SHORT" ? "short" : null;
    const opened = ymdToUtc(r[c.entryAt] ?? "", "UTC");
    const closed = ymdToUtc(r[c.exitAt] ?? "", "UTC");
    const entry = number(r[c.entryPx] ?? "");
    const exit = number(r[c.exitPx] ?? "");
    const qty = Math.abs(number(r[c.qty] ?? ""));
    const pnl = number(r[c.net >= 0 ? c.net : c.gross] ?? "");
    if (!direction || !opened || !closed || !(entry > 0) || !(exit > 0) || !(qty > 0) || !Number.isFinite(pnl)) {
      skipped++;
      continue;
    }
    const { contract, product } = splitSymbol(r[c.contract] || r[c.symbol] || "");
    trades.push({
      account_number: c.account >= 0 ? (r[c.account] ?? "").trim() : "",
      trade_key: `v:${opened}|${closed}|${entry}|${qty}|${direction}`,
      contract,
      product: c.symbol >= 0 && r[c.symbol]?.trim() ? r[c.symbol].trim() : product,
      direction,
      qty,
      entry_price: round(entry, 6),
      exit_price: round(exit, 6),
      opened_at: opened,
      closed_at: closed,
      points: round(direction === "long" ? exit - entry : entry - exit, 6),
      pnl: round(pnl, 2),
      fills_count: 2,
    });
  }
  if (trades.length === 0) return { trades, skipped, error: "No encontré trades en el CSV." };
  return { trades, skipped };
}

/** CSV de trades exportado por Tradesyncer (una fila por trade cerrado, varias cuentas). */
export function looksLikeTradesyncer(text: string): boolean {
  const head = (text.replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0] ?? "").toLowerCase();
  return head.includes("trade id") && head.includes("entry time") && head.includes("exit time");
}

/**
 * Lee el CSV de Tradesyncer. Las horas vienen en la zona horaria de quien exporta (se usa la del
 * formulario). P&L ya es neto de comisiones.
 */
export function parseTradesyncer(
  text: string,
  timeZone: string,
): { trades: (Trade & { account_number: string })[]; skipped: number; error?: string } {
  const rows = parseCsv(text.replace(/^\uFEFF/, ""), detectDelimiter(text));
  const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const c = {
    account: col("account"),
    symbol: col("symbol"),
    product: col("product"),
    side: col("side"),
    qty: col("quantity"),
    entryAt: col("entry time"),
    exitAt: col("exit time"),
    entryPx: col("entry price"),
    exitPx: col("exit price"),
    pnl: col("p&l"),
    id: col("trade id"),
  };
  if (Object.values(c).some((i) => i < 0)) {
    return { trades: [], skipped: 0, error: "Al CSV de Tradesyncer le faltan columnas (Account, Side, Entry time, Exit time, P&L, Trade ID)." };
  }
  const trades: (Trade & { account_number: string })[] = [];
  let skipped = 0;
  for (const r of rows.slice(1)) {
    if (r.every((v) => v.trim() === "")) continue;
    const side = (r[c.side] ?? "").trim().toLowerCase();
    const direction = side === "long" || side === "buy" ? "long" : side === "short" || side === "sell" ? "short" : null;
    const opened = ymdToUtc(r[c.entryAt] ?? "", timeZone);
    const closed = ymdToUtc(r[c.exitAt] ?? "", timeZone);
    const entry = number(r[c.entryPx] ?? "");
    const exit = number(r[c.exitPx] ?? "");
    const qty = Math.abs(number(r[c.qty] ?? ""));
    const pnl = number((r[c.pnl] ?? "").replace(/\$/g, ""));
    const id = (r[c.id] ?? "").trim();
    const account = (r[c.account] ?? "").trim();
    if (!direction || !opened || !closed || !(entry > 0) || !(exit > 0) || !(qty > 0) || !Number.isFinite(pnl) || !id) {
      skipped++;
      continue;
    }
    const { contract, product } = splitSymbol(r[c.symbol] ?? "");
    trades.push({
      account_number: account,
      trade_key: `s:${id}`,
      contract,
      product: (r[c.product] ?? "").trim() || product,
      direction,
      qty,
      entry_price: round(entry, 6),
      exit_price: round(exit, 6),
      opened_at: opened,
      closed_at: closed,
      points: round(direction === "long" ? exit - entry : entry - exit, 6),
      pnl: round(pnl, 2),
      fills_count: 2,
    });
  }
  if (trades.length === 0) return { trades, skipped, error: "No encontré trades en el CSV." };
  return { trades, skipped };
}
