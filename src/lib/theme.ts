export type Theme = "dark" | "light";

export const THEMES: { value: Theme; label: string }[] = [
  { value: "dark", label: "Oscuro" },
  { value: "light", label: "Claro" },
];

/** Cookie que lee el script del <head> para pintar el tema sin parpadeo. */
export const THEME_COOKIE = "theme";

export function isTheme(value: unknown): value is Theme {
  return THEMES.some((t) => t.value === value);
}

/**
 * Se ejecuta en el <head> antes de pintar: aplica el tema guardado en la
 * cookie. Así el layout no necesita leer cookies en el servidor.
 */
export const THEME_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(dark|light)/);if(m)document.documentElement.dataset.theme=m[1];}catch(e){}})();`;
