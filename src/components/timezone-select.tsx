import { timeZoneOptions } from "@/lib/timezones";

/** Selector de zona horaria con las más usadas arriba. Renderizar en el servidor. */
export function TimeZoneSelect({
  name,
  defaultValue,
  className,
}: {
  name: string;
  defaultValue: string;
  className?: string;
}) {
  const { common, all } = timeZoneOptions();
  return (
    <select name={name} defaultValue={defaultValue} className={className}>
      <optgroup label="Más usadas">
        {common.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </optgroup>
      <optgroup label="Todas">
        {all.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </optgroup>
    </select>
  );
}
