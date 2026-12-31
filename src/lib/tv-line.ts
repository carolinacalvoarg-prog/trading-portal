import { nyDay, type Walls } from "./gex";

/**
 * Línea del día para el indicador de TradingView, con los niveles en QQQ:
 * "D=20261231;CW=680;PW=675;FLIP=673.58;G=685,690". Los que no existen no van.
 */
export function tradingViewLine(
  w: Pick<Walls, "callWall" | "putWall" | "flip" | "secondary">,
  computedAt: string,
): string {
  return [
    `D=${nyDay(new Date(computedAt)).replaceAll("-", "")}`,
    w.callWall != null && `CW=${w.callWall}`,
    w.putWall != null && `PW=${w.putWall}`,
    w.flip != null && `FLIP=${w.flip.toFixed(2)}`,
    w.secondary.length > 0 && `G=${w.secondary.join(",")}`,
  ]
    .filter(Boolean)
    .join(";");
}
