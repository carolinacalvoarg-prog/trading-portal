import { cacheLife } from "next/cache";
import { AlpacaError, fetchQqqWalls, type QqqWalls } from "./alpaca";
import { fetchRatio, type Ratio } from "./mnq";

const LIFE = { stale: 60, revalidate: 300, expire: 3600 };

// Los errores se devuelven como valor: en producción "use cache" borra el mensaje de lo que se lanza.
export type WallsResult = { ok: true; data: QqqWalls } | { ok: false; reason: "auth" | "other" };

export async function getWalls(): Promise<WallsResult> {
  "use cache";
  try {
    const data = await fetchQqqWalls(new Date());
    cacheLife(LIFE);
    return { ok: true, data };
  } catch (e) {
    cacheLife("seconds");
    console.error("muros:", e);
    const auth = e instanceof AlpacaError && (e.status === 401 || e.status === 403);
    return { ok: false, reason: auth ? "auth" : "other" };
  }
}

export async function getAutoRatio(): Promise<Ratio | null> {
  "use cache";
  try {
    const ratio = await fetchRatio();
    cacheLife(LIFE);
    return ratio;
  } catch (e) {
    cacheLife("seconds");
    console.error("muros, precio de MNQ:", e);
    return null;
  }
}
