import { cacheLife } from "next/cache";
import { parseFeed, type CalendarEvent } from "./calendar";

const FEED_URL = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";

/**
 * Trae el calendario semanal de ForexFactory. Se cachea en el servidor
 * (ForexFactory limita las descargas frecuentes), así que el feed se
 * pide como mucho una vez cada pocos minutos aunque recargues la página.
 * Si la descarga falla, lanza un error y no se cachea.
 */
export async function getWeekEvents(): Promise<CalendarEvent[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 86400 });

  const res = await fetch(FEED_URL, {
    headers: { "User-Agent": "trading-portal (uso personal)" },
  });
  if (!res.ok) {
    throw new Error(`ForexFactory respondió ${res.status}`);
  }
  return parseFeed(await res.json());
}
