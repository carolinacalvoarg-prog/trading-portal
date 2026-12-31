/** Marcas de muro/suelo en los trades y su comparación. Funciones puras. */
export type WallContext = "none" | "favor" | "contra";

export const WALL_CONTEXTS: { value: WallContext; label: string }[] = [
  { value: "none", label: "No había" },
  { value: "favor", label: "A favor" },
  { value: "contra", label: "En contra" },
];

type Marked = {
  pnl: number;
  points: number;
  wall_context: WallContext | null;
  wall_reacted: boolean | null;
};

export function wallStats(trades: Marked[]) {
  return WALL_CONTEXTS.map(({ value, label }) => {
    const ts = trades.filter((t) => t.wall_context === value);
    const answered = ts.filter((t) => t.wall_reacted != null);
    return {
      value,
      label,
      count: ts.length,
      winRate: ts.length ? ts.filter((t) => t.pnl > 0).length / ts.length : null,
      avgPoints: ts.length ? ts.reduce((a, t) => a + t.points, 0) / ts.length : null,
      reacted: answered.filter((t) => t.wall_reacted).length,
      answered: answered.length,
    };
  });
}
