/** Datos de QQQ desde Alpaca (plan gratuito). Solo del lado del servidor. */
import { computeWalls, nyDay, pickExpiries, type OptionRow, type Walls } from "./gex";

const DATA_URL = "https://data.alpaca.markets";
// Las claves son de la cuenta de práctica (paper).
const TRADING_URL = "https://paper-api.alpaca.markets";

export const hasAlpacaKeys = () =>
  Boolean(process.env.ALPACA_API_KEY_ID && process.env.ALPACA_API_SECRET_KEY);

export class AlpacaError extends Error {
  constructor(
    readonly status: number,
    path: string,
    detail: string,
  ) {
    super(`Alpaca respondió ${status} en ${path}: ${detail}`);
  }
}

async function get<T>(base: string, path: string, params: Record<string, string>): Promise<T> {
  const res = await fetch(`${base}${path}?${new URLSearchParams(params)}`, {
    headers: {
      "APCA-API-KEY-ID": process.env.ALPACA_API_KEY_ID!.trim(),
      "APCA-API-SECRET-KEY": process.env.ALPACA_API_SECRET_KEY!.trim(),
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new AlpacaError(res.status, path, (await res.text()).slice(0, 200));
  return res.json() as Promise<T>;
}

type Trade = { t: string; p: number };
export type LastTrade = { price: number; time: string };

/** Última operación de QQQ: la más nueva entre IEX (tiempo real) y el consolidado con 15 min de demora. */
export async function getQqqTrade(): Promise<LastTrade> {
  const results = await Promise.allSettled(
    ["iex", "delayed_sip"].map((feed) =>
      get<{ latestTrade?: Trade }>(DATA_URL, "/v2/stocks/QQQ/snapshot", { feed }),
    ),
  );
  const trades = results
    .flatMap((r) => (r.status === "fulfilled" && r.value.latestTrade ? [r.value.latestTrade] : []))
    .sort((a, b) => Date.parse(b.t) - Date.parse(a.t));
  if (trades.length === 0) {
    const failed = results.find((r) => r.status === "rejected");
    throw failed ? failed.reason : new Error("Alpaca no devolvió operaciones de QQQ");
  }
  return { price: trades[0].p, time: trades[0].t };
}

type Contract = {
  symbol: string;
  type: "call" | "put";
  strike_price: string;
  expiration_date: string;
  open_interest?: string | null;
  open_interest_date?: string | null;
};
type Snapshot = { impliedVolatility?: number; latestQuote?: { t: string; bp: number; ap: number } };

async function getContracts(params: Record<string, string>): Promise<Contract[]> {
  const out: Contract[] = [];
  let token: string | null | undefined;
  do {
    const page = await get<{
      option_contracts: Contract[];
      next_page_token?: string | null;
      page_token?: string | null;
    }>(TRADING_URL, "/v2/options/contracts", {
      underlying_symbols: "QQQ",
      limit: "10000",
      ...params,
      ...(token ? { page_token: token } : {}),
    });
    out.push(...page.option_contracts);
    // La referencia lo llama next_page_token; un ejemplo de la guía, page_token.
    token = page.option_contracts.length > 0 ? (page.next_page_token ?? page.page_token) : null;
  } while (token);
  return out;
}

async function getSnapshots(params: Record<string, string>): Promise<Record<string, Snapshot>> {
  const out: Record<string, Snapshot> = {};
  let token: string | null | undefined;
  do {
    const page = await get<{
      snapshots: Record<string, Snapshot>;
      next_page_token?: string | null;
    }>(DATA_URL, "/v1beta1/options/snapshots/QQQ", {
      feed: "indicative",
      limit: "1000",
      ...params,
      ...(token ? { page_token: token } : {}),
    });
    Object.assign(out, page.snapshots);
    token = page.next_page_token;
  } while (token);
  return out;
}

export type QqqWalls = Walls & {
  spotTime: string;
  computedAt: string;
  /** Día del interés abierto más nuevo (YYYY-MM-DD). */
  oiDate: string | null;
};

export async function fetchQqqWalls(now: Date): Promise<QqqWalls> {
  const trade = await getQqqTrade();
  const strikes = {
    strike_price_gte: String(Math.floor(trade.price * 0.9)),
    strike_price_lte: String(Math.ceil(trade.price * 1.1)),
  };
  const contracts = await getContracts({
    ...strikes,
    expiration_date_gte: nyDay(now),
    expiration_date_lte: nyDay(new Date(now.getTime() + 50 * 86400e3)),
  });
  const expiries = pickExpiries(
    contracts.map((c) => c.expiration_date),
    now,
  );
  const snapshots: Record<string, Snapshot> = Object.assign(
    {},
    ...(await Promise.all(expiries.map((d) => getSnapshots({ ...strikes, expiration_date: d })))),
  );

  const chosen = contracts.filter((c) => expiries.includes(c.expiration_date));
  const rows: OptionRow[] = chosen.map((c) => {
    const s = snapshots[c.symbol];
    return {
      type: c.type,
      strike: Number(c.strike_price),
      expiry: c.expiration_date,
      openInterest: Number(c.open_interest ?? 0) || 0,
      bid: s?.latestQuote?.bp,
      ask: s?.latestQuote?.ap,
      quoteTime: s?.latestQuote?.t,
      iv: s?.impliedVolatility,
    };
  });
  const walls = computeWalls(rows, trade.price, now);
  if (walls.used === 0) throw new Error("La cadena de QQQ vino sin interés abierto o sin precios");

  return {
    ...walls,
    spotTime: trade.time,
    computedAt: now.toISOString(),
    oiDate: chosen.reduce<string | null>(
      (max, c) => (c.open_interest_date && (!max || c.open_interest_date > max) ? c.open_interest_date : max),
      null,
    ),
  };
}
