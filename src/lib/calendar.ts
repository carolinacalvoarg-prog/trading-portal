import type { Impact } from "./profile";

/** Evento tal como lo publica el export JSON semanal de ForexFactory. */
export type FFEvent = {
  title: string;
  country: string; // código de moneda, p. ej. "USD"
  date: string; // ISO 8601 con offset, p. ej. "2026-12-16T08:30:00-05:00"
  impact: string; // "High" | "Medium" | "Low" | "Holiday" | "Non-Economic"
  forecast?: string;
  previous?: string;
};

export type CalendarEvent = {
  id: string;
  title: string;
  currency: string;
  time: Date;
  impact: string;
  forecast: string;
  previous: string;
};

export type CalendarDay = {
  key: string; // YYYY-MM-DD en la zona horaria del usuario
  label: string;
  events: CalendarEvent[];
};

const IMPACT_RANK: Record<string, number> = { Low: 1, Medium: 2, High: 3 };

export function parseFeed(raw: unknown): CalendarEvent[] {
  if (!Array.isArray(raw)) return [];
  const events: CalendarEvent[] = [];
  raw.forEach((e: Partial<FFEvent>, i) => {
    if (!e || typeof e.title !== "string" || typeof e.date !== "string") return;
    const time = new Date(e.date);
    if (Number.isNaN(time.getTime())) return;
    events.push({
      id: `${e.date}-${e.country}-${i}`,
      title: e.title,
      currency: String(e.country ?? "").toUpperCase(),
      time,
      impact: String(e.impact ?? ""),
      forecast: e.forecast ?? "",
      previous: e.previous ?? "",
    });
  });
  return events.sort((a, b) => a.time.getTime() - b.time.getTime());
}

/** Filtra por monedas y por impacto mínimo. Los feriados de esas monedas siempre se muestran. */
export function filterEvents(
  events: CalendarEvent[],
  currencies: string[],
  minImpact: Impact,
): CalendarEvent[] {
  const min = IMPACT_RANK[minImpact];
  return events.filter(
    (e) =>
      currencies.includes(e.currency) &&
      (e.impact === "Holiday" || (IMPACT_RANK[e.impact] ?? 0) >= min),
  );
}

export function dayKey(date: Date, timeZone: string): string {
  // en-CA formatea como YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function formatTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function groupByDay(
  events: CalendarEvent[],
  timeZone: string,
): CalendarDay[] {
  const label = new Intl.DateTimeFormat("es-AR", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const days = new Map<string, CalendarDay>();
  for (const e of events) {
    const key = dayKey(e.time, timeZone);
    let day = days.get(key);
    if (!day) {
      day = { key, label: label.format(e.time), events: [] };
      days.set(key, day);
    }
    day.events.push(e);
  }
  return [...days.values()];
}
