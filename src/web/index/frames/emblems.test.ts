import { describe, expect, it } from 'vitest';
import { ARCHETYPE_KEYS, type ArchetypeKey } from '../archetype';
import type { Rgb } from '../palette';
import type { ArtPixel, GridPoint } from '../stage';
import { emblemMarks } from './emblemMarks';
import { EMBLEM, EMBLEMS, type EmblemPaint, emblemArt, emblemCells } from './emblems';

describe('the emblems', () => {
  it('reads a path of rows into the cells it fills', () => {
    expect(emblemCells('M24 5h2v1h-2zM30 6h1v2h-1z')).toEqual([
      { x: 24, y: 5 },
      { x: 25, y: 5 },
      { x: 30, y: 6 },
      { x: 30, y: 7 },
    ]);
  });

  it('gives each archetype its own mark, inside the emblem’s grid', () => {
    const marks = ARCHETYPE_KEYS.map((key) => emblemCells(EMBLEMS[key].main));
    expect(new Set(marks.map((cells) => JSON.stringify(cells))).size).toBe(6);
    for (const cells of marks) {
      expect(cells.length).toBeGreaterThan(500);
      for (const { x, y } of cells) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThan(EMBLEM.width);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThan(EMBLEM.height);
      }
    }
  });

  it('keeps each ghost layer off its mark', () => {
    for (const key of ARCHETYPE_KEYS) {
      const main = new Set(emblemCells(EMBLEMS[key].main).map(({ x, y }) => `${x},${y}`));
      const ghost = emblemCells(EMBLEMS[key].ghost);
      expect(ghost.length).toBeGreaterThan(200);
      expect(ghost.filter(({ x, y }) => main.has(`${x},${y}`))).toEqual([]);
    }
  });

  it('foils the pioneer’s and the artisan’s', () => {
    expect(ARCHETYPE_KEYS.filter((key) => EMBLEMS[key].foil)).toEqual(['pioneer', 'artisan']);
  });
});

const finishedOnStage = (key: ArchetypeKey) => {
  const pixels = emblemMarks(key, { built: 2, swept: 1 }).flatMap((mark) =>
    mark.kind === 'pixels' ? mark.pixels : [],
  );
  const at = new Map<string, ArtPixel>();
  for (const pixel of pixels) at.set(`${pixel.x},${pixel.y}`, pixel);
  return ({ x, y }: GridPoint) => at.get(`${(x - EMBLEM.width / 2) * 2},${(y - EMBLEM.height / 2) * 2}`);
};

const painted = (paint: EmblemPaint, { x, y }: GridPoint): Rgb => {
  if (!('stops' in paint)) return paint;
  const [dx, dy] = [paint.to.x - paint.from.x, paint.to.y - paint.from.y];
  const t = Math.min(1, Math.max(0, ((x - paint.from.x) * dx + (y - paint.from.y) * dy) / (dx * dx + dy * dy)));
  const after = paint.stops.findIndex(([offset]) => offset >= t);
  if (after <= 0) return paint.stops[0][1];
  const [[from, low], [to, high]] = [paint.stops[after - 1], paint.stops[after]];
  const k = (t - from) / (to - from);
  return [0, 1, 2].map((channel) => low[channel] + (high[channel] - low[channel]) * k) as unknown as Rgb;
};

const apart = (one: Rgb, other: Rgb | undefined): number =>
  other ? Math.max(...one.map((channel, index) => Math.abs(channel - (other[index] ?? 0)))) : Infinity;

describe('the finished emblem, as the card draws it', () => {
  it.each(ARCHETYPE_KEYS)('paints the %s’s cells as the stage’s finished emblem does', (key) => {
    const stage = finishedOnStage(key);
    const [panel, ghost, main] = emblemArt(key);
    const layers = EMBLEMS[key].foil ? { ghost, main } : { ghost: panel, main: ghost };
    for (const [layer, path] of [
      [layers.ghost, EMBLEMS[key].ghost],
      [layers.main, EMBLEMS[key].main],
    ] as const) {
      expect(layer?.d).toBe(path);
      for (const cell of emblemCells(path).filter((_, index) => index % 37 === 0)) {
        const shown = stage(cell);
        expect(shown?.alpha).toBeGreaterThan((layer?.alpha ?? 0) / 2);
        expect(shown?.alpha).toBeLessThanOrEqual((layer?.alpha ?? 0) + 1e-9);
        expect(apart(painted(layer?.paint ?? [0, 0, 0], cell), shown?.colour)).toBeLessThanOrEqual(2);
      }
    }
  });

  it('backs a foiled emblem with its foil, as the stage does once swept', () => {
    for (const key of ARCHETYPE_KEYS) {
      const [panel] = emblemArt(key);
      if (!EMBLEMS[key].foil) continue;
      expect(panel?.d).toBe(`M-1 -1h${EMBLEM.width + 2}v${EMBLEM.height + 2}h-${EMBLEM.width + 2}z`);
      const stage = finishedOnStage(key);
      const drawn = new Set(
        [...emblemCells(EMBLEMS[key].main), ...emblemCells(EMBLEMS[key].ghost)].map(({ x, y }) => `${x},${y}`),
      );
      const bare = Array.from({ length: EMBLEM.width * EMBLEM.height }, (_, index) => ({
        x: index % EMBLEM.width,
        y: Math.floor(index / EMBLEM.width),
      })).filter(({ x, y }, index) => index % 13 === 0 && !drawn.has(`${x},${y}`));
      expect(bare.length).toBeGreaterThan(50);
      for (const cell of bare) {
        const shown = stage(cell);
        expect(apart(painted(panel?.paint ?? [0, 0, 0], cell), shown?.colour)).toBeLessThanOrEqual(2);
      }
    }
  });
});
