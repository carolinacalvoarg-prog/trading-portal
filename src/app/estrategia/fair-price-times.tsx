import { Suspense } from "react";
import { formatTime } from "@/lib/calendar";
import { getProfile } from "@/lib/profile";

const NEW_YORK = "America/New_York";

// Horarios confirmados por Caro, en hora de Nueva York (la lámina decía 16:59; el correcto es 17:59).
const TIMES = ["09:29", "13:59", "17:59", "19:59", "02:59"];

const DAY = 24 * 60;

function toMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** Pasa una hora de Nueva York a otra zona con la diferencia horaria vigente en `now`. */
function fromNewYork(time: string, timeZone: string, now: Date) {
  const diff = toMinutes(formatTime(now, timeZone)) - toMinutes(formatTime(now, NEW_YORK));
  const total = (toMinutes(time) + diff + 2 * DAY) % DAY;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function Times({ local }: { local?: string[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
      {TIMES.map((t, i) => (
        <li key={t} className="rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-3 tabular-nums">
          <span className="block text-2xl font-semibold">{t}</span>
          {local && <span className="block text-sm text-zinc-400">{local[i]} tu hora</span>}
        </li>
      ))}
    </ul>
  );
}

async function LocalTimes() {
  const { profile } = await getProfile();
  const now = new Date();
  const local = TIMES.map((t) => fromNewYork(t, profile.timezone, now));
  // Si la zona del perfil coincide con Nueva York, la segunda línea sobra.
  return <Times local={local[0] === TIMES[0] ? undefined : local} />;
}

export function FairPriceTimes() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Horarios del precio justo</h2>
        <p className="text-sm text-zinc-400">En grande, la hora de Nueva York.</p>
      </div>
      <Suspense fallback={<Times />}>
        <LocalTimes />
      </Suspense>
    </section>
  );
}
