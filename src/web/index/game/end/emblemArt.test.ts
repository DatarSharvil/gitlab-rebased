import { readFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { ARCHETYPE_KEYS } from '../../archetype';
import { emblemArt, emblemRelic, emblemStill } from './emblemArt';

const HANDOFF = 'src/web/index/game/end/handoff';

const pixelsOf = (file: string, size: number) => {
  const png = readFileSync(file).toString('base64');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><image width="${size}" height="${size}" href="data:image/png;base64,${png}"/></svg>`;
  return new Resvg(svg).render().pixels;
};

/** The share of pixels further than `tolerance` from the reference in any channel. */
const offBy = (got: Uint8ClampedArray, want: Uint8Array, tolerance: number) => {
  let off = 0;
  for (let p = 0; p < got.length; p += 4) {
    const d = Math.max(
      Math.abs(got[p]! - want[p]!),
      Math.abs(got[p + 1]! - want[p + 1]!),
      Math.abs(got[p + 2]! - want[p + 2]!),
    );
    if (d > tolerance) off++;
  }
  return off / (got.length / 4);
};

describe('the archetype art', () => {
  it.each(ARCHETYPE_KEYS)('draws the %s still as the handoff does', (key) => {
    const want = pixelsOf(`${HANDOFF}/${key}.png`, 1024);
    expect(offBy(emblemStill(key).data, want, 24)).toBeLessThan(0.01);
  });

  it('gives each archetype its own relic, the kit’s 17 by 18', () => {
    const relics = ARCHETYPE_KEYS.map(emblemRelic);
    expect(new Set(relics.map((rows) => rows.join('|'))).size).toBe(6);
    for (const rows of relics) {
      expect(rows).toHaveLength(18);
      for (const row of rows) expect(row).toMatch(/^[.OXH]{17}$/);
    }
    expect(emblemRelic('engine')[7]).toBe('....OXHHHXOOOO...');
  });

  it('grows the emblem in from nothing, top rows first', () => {
    const empty = emblemArt('engine', 256, 1, 0);
    const ground = emblemArt('engine', 256, 1, -1);
    expect(empty.data).toEqual(ground.data);
    const early = emblemArt('engine', 256, 1, 0.3).data;
    const lit = (data: Uint8ClampedArray, from: number, to: number) => {
      let n = 0;
      for (let y = from; y < to; y++)
        for (let x = 0; x < 256; x++) if (data[(y * 256 + x) * 4] !== empty.data[(y * 256 + x) * 4]) n++;
      return n;
    };
    expect(lit(early, 20, 110)).toBeGreaterThan(lit(early, 130, 220));
  });

  it('repeats every 8 seconds', () => {
    expect(emblemArt('mentor', 256, 0.5).data).toEqual(emblemArt('mentor', 256, 8.5).data);
  });
});
