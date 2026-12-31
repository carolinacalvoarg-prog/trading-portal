"use client";

import { useOptimistic, useState, useTransition } from "react";
import { WALL_CONTEXTS, type WallContext } from "@/lib/wall-stats";
import { saveWallMark } from "../actions";

type Mark = { context: WallContext | null; reacted: boolean | null };

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-md border px-3 py-2 text-sm ${
        active ? "border-sky-400 bg-sky-950 text-sky-300" : "border-zinc-700 text-zinc-400 hover:bg-zinc-900"
      }`}
    >
      {children}
    </button>
  );
}

/** Se guarda al tocar. Volver a tocar la opción elegida la desmarca. */
export function WallMark({ tradeId, initial }: { tradeId: string; initial: Mark }) {
  const [mark, setMark] = useOptimistic(initial);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const save = (next: Mark) =>
    startTransition(async () => {
      setError(null);
      setMark(next);
      const res = await saveWallMark(tradeId, next.context, next.reacted);
      if (res.error) setError(res.error);
    });

  const near = mark.context === "favor" || mark.context === "contra";
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-zinc-800 p-4 text-sm">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2">¿Había un muro o suelo cerca de la entrada?</legend>
        <div className="flex flex-wrap gap-2">
          {WALL_CONTEXTS.map((c) => (
            <Choice
              key={c.value}
              active={mark.context === c.value}
              onClick={() => {
                const context = mark.context === c.value ? null : c.value;
                save({ context, reacted: context === "favor" || context === "contra" ? mark.reacted : null });
              }}
            >
              {c.label}
            </Choice>
          ))}
        </div>
        <p className="text-xs text-zinc-500">
          A favor: el nivel quedaba a tu espalda. En contra: quedaba enfrente, en el camino al TP.
        </p>
      </fieldset>
      {near && (
        <fieldset>
          <legend className="mb-2">¿El precio reaccionó ahí?</legend>
          <div className="flex gap-2">
            {[true, false].map((v) => (
              <Choice
                key={String(v)}
                active={mark.reacted === v}
                onClick={() => save({ ...mark, reacted: mark.reacted === v ? null : v })}
              >
                {v ? "Sí" : "No"}
              </Choice>
            ))}
          </div>
        </fieldset>
      )}
      {error && (
        <p role="alert" className="text-red-400">
          {error}
        </p>
      )}
    </section>
  );
}
