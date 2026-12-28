import { TICKS_PER_POINT_NQ } from "@/lib/risk";
import { POINT_VALUE } from "@/lib/tradovate";

type Rule = {
  title: string;
  detail: string;
  minis: number;
  /** En puntos. Ticks, dólares y ratio se calculan a partir de acá. */
  sl: number;
  tp: number;
};

// Normas validadas por Caro para una cuenta fondeada de 50K, con minis de Nasdaq (NQ).
const RULES: Rule[] = [
  { title: "Modelo 1", detail: "cuenta en cero", minis: 2, sl: 25, tp: 100 },
  { title: "Modelo 2", detail: "1ª operación", minis: 2, sl: 25, tp: 50 },
  {
    title: "Modelo 2",
    detail: "2ª operación (mismo día, si la 1ª fue TP)",
    minis: 2,
    sl: 50,
    tp: 50,
  },
  { title: "Días mínimos", detail: "con +3.000 a +4.000", minis: 1, sl: 10, tp: 10 },
];

const num = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2, useGrouping: "always" });

function Target({ points, minis, sign }: { points: number; minis: number; sign: "-" | "+" }) {
  return (
    <td className="px-2 py-2 align-top whitespace-nowrap tabular-nums sm:px-3">
      <span className="block font-medium">{num.format(points)} pts</span>
      <span className="block text-zinc-400">{num.format(points * TICKS_PER_POINT_NQ)} ticks</span>
      <span className={`block ${sign === "-" ? "text-red-400" : "text-emerald-400"}`}>
        {sign}
        {num.format(points * minis * POINT_VALUE.NQ)}
      </span>
    </td>
  );
}

export function FundedRules() {
  const head = "px-2 py-2 text-left font-medium sm:px-3";
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Normas para operar una cuenta fondeada</h2>
        <p className="text-sm text-zinc-500">Cuenta de 50K, con minis de Nasdaq (NQ).</p>
      </div>
      <div className="overflow-x-auto rounded-lg border border-zinc-800">
        <table className="w-full text-sm">
          <thead className="bg-zinc-900 text-zinc-400">
            <tr>
              <th scope="col" className={head}>Situación</th>
              <th scope="col" className={head}>Minis</th>
              <th scope="col" className={head}>SL</th>
              <th scope="col" className={head}>TP</th>
              <th scope="col" className={head}>Ratio</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {RULES.map((r) => (
              <tr key={`${r.title} ${r.detail}`}>
                <th scope="row" className="px-2 py-2 text-left align-top font-normal sm:px-3">
                  <span className="block font-medium">{r.title}</span>
                  <span className="block text-zinc-400">{r.detail}</span>
                </th>
                <td className="px-2 py-2 align-top tabular-nums sm:px-3">{r.minis}</td>
                <Target points={r.sl} minis={r.minis} sign="-" />
                <Target points={r.tp} minis={r.minis} sign="+" />
                <td className="px-2 py-2 align-top tabular-nums sm:px-3">
                  1:{num.format(r.tp / r.sl)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-zinc-500">Los montos están en USD y no incluyen comisiones.</p>
    </section>
  );
}
