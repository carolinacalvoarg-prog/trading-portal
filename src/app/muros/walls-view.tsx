import { cookies } from "next/headers";
import { connection } from "next/server";
import { ActionForm } from "@/components/action-form";
import { Badge, Field, inputClass } from "@/components/fields";
import { hasAlpacaKeys, type QqqWalls } from "@/lib/alpaca";
import { parseRatioCookie, RATIO_COOKIE, type Ratio } from "@/lib/mnq";
import { getProfile } from "@/lib/profile";
import { getAutoRatio, getWalls } from "@/lib/walls-data";
import { tradingViewLine } from "@/lib/tv-line";
import { calibrate, clearCalibration } from "./actions";
import { CopyButton } from "./copy-button";
import { INDICATOR } from "./indicator";

const int = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0, useGrouping: "always" });
const dec = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const signed = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 0,
  useGrouping: "always",
  signDisplay: "exceptZero",
});
const dayLabel = (d: string) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-lg border border-amber-900 bg-amber-950 p-4 text-sm text-amber-300">
      {children}
    </p>
  );
}

export async function WallsView() {
  await connection();
  const { user, profile } = await getProfile();
  if (!user) return null;
  if (!hasAlpacaKeys()) {
    return <Notice>Faltan las claves de Alpaca en Vercel, o falta volver a publicar el sitio.</Notice>;
  }

  const manual = parseRatioCookie((await cookies()).get(RATIO_COOKIE)?.value);
  const [walls, auto] = await Promise.all([getWalls(), manual ? null : getAutoRatio()]);
  if (!walls.ok) {
    return (
      <Notice>
        {walls.reason === "auth"
          ? "Alpaca rechazó las claves. Revisá en Vercel que estén bien copiadas."
          : "No se pudieron calcular los muros. Probá de nuevo en unos minutos."}
      </Notice>
    );
  }

  const when = new Intl.DateTimeFormat("es-AR", {
    timeZone: profile.timezone,
    day: "numeric",
    month: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const ratio = manual ?? auto;
  return (
    <>
      <Summary data={walls.data} ratio={ratio} time={(iso) => when.format(new Date(iso))} />
      <HowToRead />
      <TradingView line={tradingViewLine(walls.data, walls.data.computedAt)} />
      <Conversion ratio={ratio} manual={manual != null} time={(iso) => when.format(new Date(iso))} />
      <Profile data={walls.data} ratio={ratio} />
      <Source data={walls.data} />
    </>
  );
}

type Time = (iso: string) => string;

function Summary({ data, ratio, time }: { data: QqqWalls; ratio: Ratio | null; time: Time }) {
  const calm = data.total >= 0;
  const levels = [
    { name: "Muro arriba", value: data.callWall, dot: "bg-sky-500" },
    { name: "Suelo abajo", value: data.putWall, dot: "bg-red-500" },
    { name: "Cambio de régimen", value: data.flip, dot: "bg-zinc-500" },
  ];
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-zinc-800 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone={calm ? "emerald" : "amber"}>{calm ? "Tranquilo" : "Nervioso"}</Badge>
        <span className="text-xs text-zinc-500">Calculado el {time(data.computedAt)}</span>
      </div>
      <p className="text-sm text-zinc-400">
        {calm
          ? "Los dealers tienden a frenar los movimientos: el precio suele correr menos."
          : "Los dealers tienden a acompañar los movimientos: el precio suele correr más."}
      </p>
      <dl className="grid gap-3 sm:grid-cols-3">
        {levels.map((l) => (
          <div key={l.name} className="rounded-lg bg-zinc-900 p-3">
            <dt className="flex items-center gap-2 text-sm text-zinc-400">
              <span aria-hidden className={`h-2 w-2 rounded-full ${l.dot}`} />
              {l.name}
            </dt>
            {l.value == null ? (
              <dd className="mt-1 text-sm text-zinc-500">No aparece cerca del precio</dd>
            ) : (
              <>
                <dd className="mt-1 text-2xl font-semibold tabular-nums">
                  {ratio ? int.format(l.value * ratio.value) : dec.format(l.value)}
                </dd>
                <dd className="text-xs text-zinc-500">
                  {ratio
                    ? `QQQ ${dec.format(l.value)} · a ${signed.format((l.value - data.spot) * ratio.value)} pts`
                    : "en QQQ"}
                </dd>
              </>
            )}
          </div>
        ))}
      </dl>
      <p className="text-xs text-zinc-500">
        Precio usado: QQQ {dec.format(data.spot)}
        {ratio && ` (MNQ ≈ ${int.format(data.spot * ratio.value)})`}, del {time(data.spotTime)}.
        {data.secondary.length > 0 &&
          ` Otros niveles con mucha gamma: ${data.secondary
            .map((s) => (ratio ? int.format(s * ratio.value) : dec.format(s)))
            .join(" · ")}.`}
      </p>
    </section>
  );
}

function TradingView({ line }: { line: string }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-800 p-4">
      <div className="flex flex-col gap-1">
        <h2 className="font-semibold">Verlo en TradingView</h2>
        <p className="text-sm text-zinc-500">
          Copiá la línea de hoy y pegala en el indicador. Dibuja los muros en MNQ, NQ, NAS100 o QQQ.
        </p>
      </div>
      <code className="rounded-md bg-zinc-900 px-3 py-2 text-xs break-all">{line}</code>
      <div className="flex flex-wrap gap-3">
        <CopyButton text={line} label="Copiar la línea" primary />
        <CopyButton text={INDICATOR} label="Copiar el indicador" />
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-zinc-400">Cómo instalarlo (una sola vez)</summary>
        <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-zinc-400">
          <li>Tocá «Copiar el indicador».</li>
          <li>En TradingView, abrí el Editor de Pine, borrá lo que haya y pegá el código.</li>
          <li>Guardalo y elegí «Añadir al gráfico».</li>
          <li>Abrí la configuración del indicador y pegá la línea en «Línea del día».</li>
        </ol>
        <p className="mt-2 text-zinc-500">
          Después, cada día cambiás solo la línea. Si es de otro día, el gráfico te avisa. Usalo en
          gráficos de minutos u horas.
        </p>
      </details>
    </section>
  );
}

function Conversion({ ratio, manual, time }: { ratio: Ratio | null; manual: boolean; time: Time }) {
  return (
    <section className="flex flex-col gap-3">
      {!ratio && (
        <Notice>
          Ahora no se puede comparar MNQ con QQQ, así que los niveles están en QQQ. Pasa cuando QQQ está
          cerrado o si Yahoo no responde. Con la bolsa abierta podés cargar el precio acá abajo.
        </Notice>
      )}
      <details className="rounded-lg border border-zinc-800 p-4 text-sm" open={!ratio}>
        <summary className="cursor-pointer text-zinc-400">
          Conversión a MNQ
          {ratio &&
            `: 1 punto de QQQ = ${dec.format(ratio.value)} de MNQ (${manual ? "ajuste tuyo" : "Yahoo Finance"}, ${time(ratio.time)})`}
        </summary>
        <div className="mt-4 flex flex-col gap-4">
          <p className="text-zinc-500">
            Si los niveles no coinciden con tu gráfico, poné el precio de MNQ que ves ahora. El ajuste
            dura 12 horas en este dispositivo y se hace con la bolsa de Nueva York abierta.
          </p>
          <ActionForm action={calibrate} submitLabel="Ajustar">
            <Field label="Precio de MNQ ahora">
              <input name="mnq" className={inputClass} inputMode="decimal" autoComplete="off" required />
            </Field>
          </ActionForm>
          {manual && (
            <form action={clearCalibration}>
              <button className="py-1 text-sky-400">Volver a la conversión automática</button>
            </form>
          )}
        </div>
      </details>
    </section>
  );
}

/** Gamma neta por strike, de mayor a menor precio, como en un gráfico. */
function Profile({ data, ratio }: { data: QqqWalls; ratio: Ratio | null }) {
  const { spot, flip } = data;
  const shown = data.profile
    .filter((p) => Math.abs(p.strike / spot - 1) <= 0.03 || p.strike === data.callWall || p.strike === data.putWall)
    .reverse();
  const max = Math.max(1, ...shown.map((p) => Math.abs(p.net)));

  // Las líneas de precio y de cambio van entre los strikes que las rodean.
  const lines = [
    { label: "Precio", value: spot },
    ...(flip != null && Math.abs(flip / spot - 1) <= 0.03 ? [{ label: "Cambio", value: flip }] : []),
  ].sort((a, b) => b.value - a.value);
  const items = shown.flatMap((p, i) => {
    const above = i === 0 ? Infinity : shown[i - 1].strike;
    return [
      ...lines.filter((l) => l.value < above && l.value >= p.strike).map((l) => ({ line: l })),
      { row: p },
    ];
  });

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-semibold">Gamma por precio</h2>
        <p className="text-sm text-zinc-500">
          Millones de USD que los dealers cubren por cada 1% que se mueve QQQ.
        </p>
      </div>
      <ul className="flex flex-wrap gap-4 text-xs text-zinc-400">
        <li className="flex items-center gap-2">
          <span aria-hidden className="h-2 w-2 rounded-full bg-red-500" /> Pesan más los puts
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden className="h-2 w-2 rounded-full bg-sky-500" /> Pesan más los calls
        </li>
      </ul>
      <table className="w-full table-fixed text-xs tabular-nums">
        <colgroup>
          <col className={ratio ? "w-28 sm:w-36" : "w-16"} />
          <col />
          <col className="w-14 sm:w-20" />
        </colgroup>
        <thead className="text-zinc-500">
          <tr>
            <th scope="col" className="pb-2 text-left font-medium">
              {ratio ? "MNQ · QQQ" : "QQQ"}
            </th>
            <th scope="col" className="pb-2 font-medium">
              <span className="sr-only">Nivel</span>
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              Gamma
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            if ("line" in item) {
              const { label, value } = item.line;
              return (
                <tr key={label}>
                  <td colSpan={3} className="py-1">
                    <span className="flex items-center gap-2 text-zinc-300">
                      {label} {ratio ? int.format(value * ratio.value) : dec.format(value)}
                      <span aria-hidden className="flex-1 border-t border-dashed border-zinc-500" />
                    </span>
                  </td>
                </tr>
              );
            }
            const p = item.row;
            const tag = p.strike === data.callWall ? "Muro" : p.strike === data.putWall ? "Suelo" : null;
            const width = `${(Math.abs(p.net) / max) * 50}%`;
            return (
              <tr
                key={p.strike}
                title={`QQQ ${dec.format(p.strike)}: calls ${int.format(p.call / 1e6)} M, puts ${int.format(p.put / 1e6)} M, neto ${signed.format(p.net / 1e6)} M`}
                className={`hover:bg-zinc-900 ${tag ? "font-semibold text-zinc-100" : "text-zinc-400"}`}
              >
                <th scope="row" className={`py-0.5 text-left whitespace-nowrap ${tag ? "font-semibold" : "font-normal"}`}>
                  {ratio && `${int.format(p.strike * ratio.value)} · `}
                  {dec.format(p.strike)}
                </th>
                <td className="relative h-5">
                  <span aria-hidden className="absolute inset-y-0 left-1/2 border-l border-zinc-700" />
                  <span
                    aria-hidden
                    className={`absolute inset-y-1 ${p.net < 0 ? "right-1/2 rounded-l bg-red-500" : "left-1/2 rounded-r bg-sky-500"}`}
                    style={{ width }}
                  />
                  {tag && (
                    <span
                      className={`absolute inset-y-0 flex items-center ${p.net < 0 ? "left-1/2 pl-2" : "right-1/2 pr-2"}`}
                    >
                      {tag}
                    </span>
                  )}
                </td>
                <td className="py-0.5 text-right">{signed.format(p.net / 1e6)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function HowToRead() {
  return (
    <section className="flex flex-col gap-2 text-sm text-zinc-400">
      <h2 className="font-semibold text-zinc-100">Cómo leer los tres niveles</h2>
      <ul className="flex list-disc flex-col gap-1 pl-5">
        <li>
          <strong>Muro (arriba):</strong> como un techo. Al precio le suele costar pasarlo, y a veces lo
          atrae.
        </li>
        <li>
          <strong>Suelo (abajo):</strong> como un piso. Puede frenar la caída, pero si se rompe, la baja
          puede acelerarse.
        </li>
        <li>
          <strong>Cambio:</strong> la línea que separa dos climas:
          <ul className="mt-1 flex list-[circle] flex-col gap-1 pl-5">
            <li>
              <strong>Precio arriba del cambio, tranquilo:</strong> los dealers venden cuando sube y
              compran cuando baja. Eso frena, y el precio suele ir y venir.
            </li>
            <li>
              <strong>Precio abajo del cambio, nervioso:</strong> hacen lo contrario, venden cuando baja
              y compran cuando sube. Eso empuja, y los movimientos suelen ser más largos.
            </li>
          </ul>
        </li>
      </ul>
    </section>
  );
}

function Source({ data }: { data: QqqWalls }) {
  return (
    <p className="text-xs text-zinc-500">
      Es una estimación, no una señal de entrada: supone que los dealers (los grandes operadores del otro
      lado de las opciones) compraron los calls y vendieron los puts. El interés abierto cambia una vez
      por día
      {data.oiDate && ` (último dato: ${dayLabel(data.oiDate)})`}. Vencimientos usados:{" "}
      {data.expiries.map(dayLabel).join(", ")}. Datos de Alpaca, con {int.format(data.used)} series y el{" "}
      {int.format(data.coverage * 100)}% del interés abierto.
    </p>
  );
}
