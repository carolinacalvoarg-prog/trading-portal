/** Zonas que más se usan, primero en las listas. */
const COMMON = [
  "America/Argentina/Buenos_Aires",
  "America/New_York",
  "America/Chicago",
  "UTC",
  "Europe/London",
  "America/Sao_Paulo",
  "America/Santiago",
  "America/Bogota",
  "America/Mexico_City",
  "Europe/Madrid",
];

const LABELS: Record<string, string> = {
  "America/Argentina/Buenos_Aires": "Buenos Aires (Argentina)",
  "America/New_York": "Nueva York (ET)",
  "America/Chicago": "Chicago (CT, hora de CME)",
  UTC: "UTC",
  "Europe/London": "Londres",
  "America/Sao_Paulo": "San Pablo",
  "America/Santiago": "Santiago de Chile",
  "America/Bogota": "Bogotá",
  "America/Mexico_City": "Ciudad de México",
  "Europe/Madrid": "Madrid",
};

/** True si el runtime reconoce la zona (acepta alias como America/Buenos_Aires). */
export function isValidTimeZone(tz: string): boolean {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Lleva alias viejos a un nombre único (America/Buenos_Aires → America/Argentina/Buenos_Aires). */
export function normalizeTimeZone(tz: string): string {
  const aliases: Record<string, string> = {
    "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
    "America/Cordoba": "America/Argentina/Cordoba",
    "America/Catamarca": "America/Argentina/Catamarca",
    "America/Jujuy": "America/Argentina/Jujuy",
    "America/Mendoza": "America/Argentina/Mendoza",
    "Etc/UTC": "UTC",
  };
  return aliases[tz] ?? tz;
}

export type TimeZoneOption = { value: string; label: string };

/** Opciones para un <select>: las comunes arriba, después todas ordenadas. */
export function timeZoneOptions(): { common: TimeZoneOption[]; all: TimeZoneOption[] } {
  const all = [
    ...new Set(Intl.supportedValuesOf("timeZone").map(normalizeTimeZone)),
  ]
    .filter((tz) => !COMMON.includes(tz) && isValidTimeZone(tz))
    .sort()
    .map((tz) => ({ value: tz, label: tz.replace(/_/g, " ") }));
  const common = COMMON.filter(isValidTimeZone).map((tz) => ({ value: tz, label: LABELS[tz] ?? tz }));
  return { common, all };
}
