/** Texto recortado o null si está vacío. */
export function text(fd: FormData, key: string): string | null {
  const v = String(fd.get(key) ?? "").trim();
  return v === "" ? null : v;
}

/**
 * Número o null si está vacío. Acepta "50.000", "50000", "1.234,5" y "1234.5".
 * Devuelve NaN si no es un número válido.
 */
export function num(fd: FormData, key: string): number | null {
  let v = String(fd.get(key) ?? "").trim().replace(/[\s$%]/g, "");
  if (v === "") return null;
  if (v.includes(",")) v = v.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, "");
  return Number(v);
}

export function isUuid(v: unknown): v is string {
  return (
    typeof v === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
  );
}
