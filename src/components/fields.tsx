export const inputClass =
  "rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm";

export function Field({
  label,
  help,
  children,
}: {
  label: string;
  help?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span>{label}</span>
      {children}
      {help && <span className="text-xs text-zinc-500">{help}</span>}
    </label>
  );
}

export function Badge({
  children,
  tone = "zinc",
}: {
  children: React.ReactNode;
  tone?: "zinc" | "emerald" | "sky" | "red" | "amber";
}) {
  const tones = {
    zinc: "bg-zinc-800 text-zinc-300",
    emerald: "bg-emerald-950 text-emerald-300",
    sky: "bg-sky-950 text-sky-300",
    red: "bg-red-950 text-red-300",
    amber: "bg-amber-950 text-amber-300",
  };
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}
