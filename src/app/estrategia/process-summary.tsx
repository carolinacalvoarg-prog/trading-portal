type Cell = { main: string; detail?: string };

type Phase = { name: string; stop: Cell; target: Cell; duration: Cell; model: Cell };

// Resumen de la lámina "Todo el proceso en una pantalla" que pasó Caro.
const PHASES: Phase[] = [
  {
    name: "Evaluación",
    stop: { main: "25 puntos", detail: "-1.000 USD" },
    target: { main: "38 puntos", detail: "+1.500 USD" },
    duration: { main: "2 días", detail: "ganadores" },
    model: { main: "Reversión o continuación" },
  },
  {
    name: "Día grande",
    stop: { main: "25 puntos", detail: "-1.000 USD" },
    target: { main: "100 puntos", detail: "+4.000 USD" },
    duration: { main: "1 día", detail: "con 2 balas" },
    model: { main: "Solo reversión" },
  },
  {
    name: "Días mínimos",
    stop: { main: "150 USD", detail: "1 a 1" },
    target: { main: "150 USD", detail: "por día" },
    duration: { main: "5 días", detail: "y retiro" },
    model: { main: "Reversión o continuación" },
  },
];

const COLUMNS = [
  { key: "stop", label: "Stop" },
  { key: "target", label: "Objetivo" },
  { key: "duration", label: "Cuánto dura" },
  { key: "model", label: "Modelo" },
] as const;

function CellText({ cell }: { cell: Cell }) {
  return (
    <>
      <span className="block font-medium">{cell.main}</span>
      {cell.detail && <span className="block text-zinc-400">{cell.detail}</span>}
    </>
  );
}

export function ProcessSummary() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Todo el proceso</h2>
        <p className="text-sm text-zinc-400">
          Cuenta de 50K. Una operación al día por cuenta, en todas las fases.
        </p>
      </div>

      {/* Celular: una ficha por fase. */}
      <ul className="flex flex-col gap-3 md:hidden">
        {PHASES.map((p) => (
          <li key={p.name} className="rounded-lg border border-zinc-800 p-4">
            <h3 className="font-semibold">{p.name}</h3>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm tabular-nums">
              {COLUMNS.map((c) => (
                <div key={c.key}>
                  <dt className="text-zinc-500">{c.label}</dt>
                  <dd>
                    <CellText cell={p[c.key]} />
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-hidden rounded-lg border border-zinc-800 md:block">
        <table className="w-full text-sm tabular-nums">
          <thead className="bg-zinc-900 text-zinc-400">
            <tr>
              <th scope="col" className="px-4 py-2 text-left font-medium">Fase</th>
              {COLUMNS.map((c) => (
                <th key={c.key} scope="col" className="px-4 py-2 text-left font-medium">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {PHASES.map((p) => (
              <tr key={p.name}>
                <th scope="row" className="px-4 py-3 text-left align-top font-semibold">
                  {p.name}
                </th>
                {COLUMNS.map((c) => (
                  <td key={c.key} className="px-4 py-3 align-top">
                    <CellText cell={p[c.key]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
