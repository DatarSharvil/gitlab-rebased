import type { ArchetypeKey } from '../../index/archetype';
import { emblemCells } from '../../index/game/end/emblemArt';
import { css } from '../../index/palette';

/** The emblem's grid, the same 24 by 24 the card's art panel builds in depth. */
export const EMBLEM = { width: 24, height: 24 } as const;

export interface EmblemLayer {
  d: string;
  fill: string;
}

/** The emblem drawn flat: its front faces at rest, one path per colour, runs of a row joined. */
export const emblemLayers = (key: ArchetypeKey): EmblemLayer[] => {
  const rows = new Map<string, Map<number, number[]>>();
  for (const { x, y, colour } of emblemCells(key, 1)) {
    const fill = css(colour);
    const byRow = rows.get(fill) ?? new Map<number, number[]>();
    rows.set(fill, byRow);
    byRow.set(y, [...(byRow.get(y) ?? []), x]);
  }
  return [...rows].map(([fill, byRow]) => ({
    fill,
    d: [...byRow]
      .flatMap(([y, xs]) => {
        const runs: string[] = [];
        let start = xs[0] as number;
        let end = start;
        for (const x of [...xs.slice(1), Number.NaN]) {
          if (x === end + 1) {
            end = x;
            continue;
          }
          runs.push(`M${start} ${y}h${end - start + 1}v1h-${end - start + 1}z`);
          start = x;
          end = x;
        }
        return runs;
      })
      .join(''),
  }));
};
