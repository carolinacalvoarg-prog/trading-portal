import type { Metadata } from "next";
import Image, { type StaticImageData } from "next/image";
import { Nav } from "../nav";
import { FairPriceTimes } from "./fair-price-times";
import { ProcessSummary } from "./process-summary";
import aLaBaja from "./ejemplos/a-la-baja.jpg";
import cierreSobreMaximo from "./ejemplos/cierre-sobre-maximo.jpg";
import continuacion from "./ejemplos/continuacion.jpg";
import dosTp from "./ejemplos/dos-tp.jpg";
import reversion from "./ejemplos/reversion.jpg";

export const metadata: Metadata = { title: "Estrategia" };

type Example = {
  title: string;
  image: StaticImageData;
  alt: string;
  notes: string[];
};

type Model = { title: string; summary: string; examples: Example[] };

// Textos de las láminas de Caro; las imágenes son solo el gráfico de cada una.
const MODELS: Model[] = [
  {
    title: "Modelo 1 · Continuación",
    summary: "Si en la apertura rompe un mínimo o un máximo.",
    examples: [
      {
        title: "Rompe el máximo en la apertura",
        image: continuacion,
        alt: "Compra a las 9:30 cuando la vela rompe por encima del rango previo, con 25 puntos de stop y 38 de take profit.",
        notes: ["2 contratos", "SL 25 puntos (-1.000 USD)", "TP 38 puntos (+1.500 USD)"],
      },
    ],
  },
  {
    title: "Modelo 2 · Reversión",
    summary:
      "Esperás el rompimiento de estructura hacia el precio justo y entrás con dirección al precio justo.",
    examples: [
      {
        title: "Venta hacia el precio justo",
        image: reversion,
        alt: "Después de una suba, venta al romper la estructura a la baja, con el take profit en la zona de precio justo.",
        notes: ["2 contratos", "SL -1.000 USD", "TP +4.000 USD, en el precio justo"],
      },
      {
        title: "Cierre sobre el máximo",
        image: cierreSobreMaximo,
        alt: "Después de una caída desde las 9:30, compra a mercado cuando una vela cierra sobre el máximo anterior.",
        notes: ["2 contratos hacia el precio justo", "SL 25 puntos", "TP 38 puntos"],
      },
      {
        title: "Una entrada, 2 TP",
        image: dosTp,
        alt: "Dos tramos de compra seguidos después de una caída, marcados 1 y 2, cada uno con su stop y su take profit.",
        notes: [
          "TP 1: después del rompimiento de estructura",
          "TP 2: desplazamiento hacia el precio justo",
        ],
      },
      {
        title: "Si rompe a la baja",
        image: aLaBaja,
        alt: "Después de una suba, dos ventas seguidas al romper la estructura a la baja, en dirección al precio justo.",
        notes: ["Entrás en venta", "Mismo TP y mismo stop", "Mismo patrón, otra dirección"],
      },
    ],
  },
];

function ExampleCard({ example }: { example: Example }) {
  return (
    <li className="flex flex-col gap-3">
      <a
        href={example.image.src}
        target="_blank"
        rel="noreferrer"
        aria-label={`Ampliar gráfico: ${example.title}`}
        className="block overflow-hidden rounded-2xl border border-zinc-800"
      >
        <Image
          src={example.image}
          alt={example.alt}
          sizes="(min-width: 768px) 480px, 100vw"
          className="h-auto w-full"
        />
      </a>
      <div className="flex flex-col gap-1">
        <h4 className="font-medium">{example.title}</h4>
        <ul className="text-sm text-zinc-400">
          {example.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </div>
    </li>
  );
}

export default function EstrategiaPage() {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 p-4 sm:p-6">
        <h1 className="sr-only">Estrategia</h1>
        <FairPriceTimes />
        <ProcessSummary />
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">Ejemplos de entradas</h2>
          <p className="text-sm text-zinc-500">Tocá un gráfico para verlo más grande.</p>
        </div>
        {MODELS.map((m) => (
          <section key={m.title} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h3 className="text-lg font-semibold">{m.title}</h3>
              <p className="text-sm text-zinc-400">{m.summary}</p>
            </div>
            <ul className="grid gap-x-6 gap-y-8 md:grid-cols-2">
              {m.examples.map((e) => (
                <ExampleCard key={e.title} example={e} />
              ))}
            </ul>
          </section>
        ))}
      </main>
    </>
  );
}
