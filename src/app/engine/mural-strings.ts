/** O desenho do barbante que liga duas cartas do mural. Funções puras. */
export type Pin = { x: number; y: number };

const SAG = 28;

/** `side` é o quanto a curva sai para o lado quando os dois alfinetes estão na mesma coluna. */
export function stringPath(a: Pin, b: Pin, side = 90): string {
  const sameColumn = Math.abs(a.x - b.x) < 8;
  const x = Math.round((a.x + b.x) / 2 - (sameColumn ? side : 0));
  const y = Math.round((a.y + b.y) / 2 + (sameColumn ? 0 : SAG));
  return `M${a.x} ${a.y} Q${x} ${y} ${b.x} ${b.y}`;
}
