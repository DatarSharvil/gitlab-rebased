import { describe, expect, it } from 'vitest';
import { coverStage } from './frames/coverStage';
import { finaleStage } from './frames/finaleStage';
import {
  BAYER8,
  createGlow,
  decayGlow,
  ditherField,
  FIELD_LEVELS,
  fieldFade,
  followPointer,
  groundLevel,
  groundTile,
  hairlines,
  litColour,
  meshColour,
  paintMesh,
  stampGlow,
  stampWake,
  valueNoise,
  type WakeTrack,
} from './ground';
import { type FrameStage, stageCells } from './stage';

const COVER = { portrait: false } as const;

describe('BAYER8', () => {
  it('is the 8×8 ordered-dither matrix, as thresholds in (0, 1)', () => {
    expect(BAYER8.every((value) => value > 0 && value < 1)).toBe(true);
    expect(new Set(Array.from(BAYER8)).size).toBe(64);
  });
});

describe('valueNoise', () => {
  it('repeats every period, so a tile built from it is seamless', () => {
    expect(valueNoise(3.3 + 8, 1.7, 8)).toBeCloseTo(valueNoise(3.3, 1.7, 8), 12);
    expect(valueNoise(3.3, 1.7 - 8, 8)).toBeCloseTo(valueNoise(3.3, 1.7, 8), 12);
  });

  it('stays between 0 and 1', () => {
    for (let x = 0; x < 16; x += 0.37) expect(valueNoise(x, x * 0.6, 16)).toSatisfy((v: number) => v >= 0 && v <= 1);
  });
});

describe('groundTile', () => {
  const tile = groundTile();

  it('scatters faint dots across a 64-cell square', () => {
    expect(tile.cells).toBe(64);
    expect(tile.dots.length).toBeGreaterThan(200);
    expect(tile.dots.length).toBeLessThan(64 * 64);
    for (const dot of tile.dots) {
      expect(dot.alpha).toBeGreaterThanOrEqual(0.04);
      expect(dot.alpha).toBeLessThanOrEqual(0.24);
      expect(dot.x).toBeLessThan(64);
      expect(dot.y).toBeLessThan(64);
    }
  });

  it('puts its tiny crosses on a checkerboard', () => {
    expect(tile.crosses.length).toBeGreaterThan(0);
    expect(tile.crosses.every(({ x, y }) => (x + y) % 2 === 0)).toBe(true);
  });

  it('is the same tile every time', () => {
    expect(groundTile()).toEqual(tile);
  });
});

describe('meshColour', () => {
  it('glows magenta at the magenta anchor on the right', () => {
    const [r, g, b] = meshColour(0.93, 0.52, 0, COVER);
    expect(r).toBeGreaterThan(g * 1.5);
    expect(b).toBeGreaterThan(g * 1.5);
  });

  it('dims in portrait', () => {
    const wide = meshColour(0.5, 0.38, 0, COVER);
    const tall = meshColour(0.5, 0.38, 0, { ...COVER, portrait: true });
    expect(tall[0]).toBeLessThan(wide[0]);
  });

  it('drifts with time', () => {
    expect(meshColour(0.4, 0.5, 30, COVER)).not.toEqual(meshColour(0.4, 0.5, 0, COVER));
  });
});

describe('paintMesh', () => {
  it('fills every pixel opaque, sampled at pixel centres', () => {
    const data = new Uint8ClampedArray(4 * 4 * 3);
    paintMesh(data, 4, 3, 0, COVER);
    expect(Array.from({ length: 12 }, (_, index) => data[index * 4 + 3])).toEqual(new Array(12).fill(255));
    const [r, g, b] = meshColour(0.625, 0.5, 0, COVER);
    expect([data[(1 * 4 + 2) * 4], data[(1 * 4 + 2) * 4 + 1], data[(1 * 4 + 2) * 4 + 2]]).toEqual([
      Math.round(r),
      Math.round(g),
      Math.round(b),
    ]);
  });
});

describe('fieldFade', () => {
  it('on the cover, darkens the bottom of the screen', () => {
    expect(fieldFade(0, false)).toBe(1);
    expect(fieldFade(0.8, false)).toBe(1);
    expect(fieldFade(1, false)).toBeLessThan(0.4);
    expect(fieldFade(1, false)).toBeGreaterThan(0.24);
  });
});

describe('ditherField', () => {
  it('quantises each channel to 14 levels, keeping black black', () => {
    const data = new Uint8ClampedArray([0, 128, 255, 255, 200, 60, 90, 255]);
    ditherField(data, 2, 1, false);
    const levels = new Set(Array.from({ length: 15 }, (_, level) => Math.round((level * 255) / FIELD_LEVELS)));
    expect(data[0]).toBe(0);
    for (const index of [1, 2, 4, 5, 6]) expect(levels.has(data[index] ?? -1)).toBe(true);
    expect(data[3]).toBe(255);
  });
});

describe('glow', () => {
  it('lights a soft disc that is full at its centre and dark past its radius', () => {
    const glow = createGlow(20, 20);
    stampGlow(glow, { x: 10, y: 10 }, { x: 10, y: 10 }, 4, 1);
    expect(glow.values[10 * 20 + 10]).toBe(1);
    expect(glow.values[10 * 20 + 12]).toBeGreaterThan(0);
    expect(glow.values[10 * 20 + 12]).toBeLessThan(1);
    expect(glow.values[10 * 20 + 15]).toBe(0);
  });

  it('lights the whole path between two pointer positions', () => {
    const glow = createGlow(40, 10);
    stampGlow(glow, { x: 5, y: 5 }, { x: 35, y: 5 }, 3, 1);
    for (let x = 5; x <= 35; x++) expect(glow.values[5 * 40 + x]).toBeGreaterThan(0.5);
  });

  it('keeps the brighter light where stamps overlap rather than adding them', () => {
    const glow = createGlow(10, 10);
    stampGlow(glow, { x: 5, y: 5 }, { x: 5, y: 5 }, 3, 0.6);
    stampGlow(glow, { x: 5, y: 5 }, { x: 5, y: 5 }, 3, 0.6);
    expect(glow.values[55]).toBeCloseTo(0.6);
  });

  it('fades by a factor each frame and goes dark below a floor', () => {
    const glow = createGlow(2, 1);
    glow.values[0] = 1;
    glow.values[1] = 0.0205;
    expect(decayGlow(glow, 0.972, 0.02)).toBe(true);
    expect(glow.values[0]).toBeCloseTo(0.972);
    expect(glow.values[1]).toBe(0);
    glow.values[0] = 0.01;
    expect(decayGlow(glow, 0.972, 0.02)).toBe(false);
  });
});

describe('litColour', () => {
  it('brightens the ground under the light', () => {
    const [r, g, b] = litColour(100, 50, 20, 0.5, false);
    expect(r).toBeGreaterThan(100);
    expect(g).toBeGreaterThan(50);
    expect(b).toBeGreaterThan(20);
  });

  it('flashes most of the way to white', () => {
    const [r] = litColour(100, 50, 20, 0.6, true);
    expect(r).toBeGreaterThan(200);
  });
});

describe('stampWake', () => {
  const fresh = (): WakeTrack => ({ glow: createGlow(100, 100) });

  it('trails the lead block along the way it moved', () => {
    const wake = fresh();
    stampWake(wake, { x: 10, y: 50 }, 1, 0, false);
    stampWake(wake, { x: 60, y: 50 }, 1, 0, false);
    for (let x = 15; x <= 60; x += 5) expect(wake.glow.values[50 * 100 + x]).toBeGreaterThan(0.2);
  });

  it('glows around a resting lead only where it may rest', () => {
    const wake = fresh();
    stampWake(wake, { x: 50, y: 50 }, 1, 0, false);
    wake.glow.values.fill(0);
    stampWake(wake, { x: 50, y: 50 }, 1, 0, false);
    expect(wake.glow.values.some((value) => value > 0)).toBe(false);
    stampWake(wake, { x: 50, y: 50 }, 1, 0, true);
    expect(wake.glow.values[50 * 100 + 50]).toBeGreaterThan(0.1);
  });

  it('leaves no stroke across a jump', () => {
    const wake = fresh();
    stampWake(wake, { x: 5, y: 5 }, 1, 0, false);
    wake.glow.values.fill(0);
    stampWake(wake, { x: 95, y: 95 }, 1, 0, false);
    expect(wake.glow.values[50 * 100 + 50]).toBe(0);
  });
});

describe('followPointer', () => {
  it('glides toward the pointer and lights up faster than it fades', () => {
    const on = followPointer({ x: 0, y: 0, intensity: 0 }, { x: 100, y: 50 });
    expect(on.x).toBeGreaterThan(0);
    expect(on.x).toBeLessThan(100);
    expect(on.y).toBeCloseTo(on.x / 2);
    const off = followPointer({ x: 0, y: 0, intensity: 1 }, undefined);
    expect(on.intensity).toBeGreaterThan(1 - off.intensity);
    expect(off.x).toBe(0);
  });

  it('moves as far in two 120 Hz frames as in one 60 Hz frame', () => {
    const half = followPointer(
      followPointer({ x: 0, y: 0, intensity: 0 }, { x: 100, y: 0 }, 0.5),
      { x: 100, y: 0 },
      0.5,
    );
    expect(half.x).toBeCloseTo(40);
  });
});

describe('hairlines', () => {
  it('draws four faint vertical lines across the screen', () => {
    const lines = hairlines(1000, undefined);
    expect(lines).toHaveLength(4);
    expect(lines.every(({ x }) => x > 0 && x < 1000)).toBe(true);
    const gaps = lines.slice(1).map(({ x }, index) => x - (lines[index]?.x ?? 0));
    expect(new Set(gaps).size).toBe(1);
    expect(lines.every(({ glow }) => glow === 0)).toBe(true);
  });

  it('brightens the line nearest the pointer', () => {
    const [first, second] = hairlines(1000, { x: 120, y: 0, intensity: 1 });
    expect(first?.glow).toBeGreaterThan(0.9);
    expect(second?.glow).toBe(0);
  });
});

describe('groundLevel', () => {
  const cover = coverStage(stageCells(10));
  const middle: FrameStage = { ...cover, scene: undefined, lead: 0 };
  const finale = finaleStage(middle);

  it('is full on the cover with the pointer light on and the wake held back', () => {
    expect(groundLevel([cover], 0, 0)).toEqual({ level: 1, light: 1, wake: 0, rest: true });
  });

  it('dims as the reader leaves the cover, handing over from the light to the wake', () => {
    const leaving = groundLevel([cover], 0, 0.5);
    expect(leaving.level).toBeCloseTo(1 - 0.55 * 0.5, 1);
    expect(leaving.light).toBe(0);
    expect(leaving.wake).toBe(1);
  });

  it('fades out over the frame after the cover', () => {
    expect(groundLevel([cover, middle], 1, 0).level).toBeCloseTo(0.45);
    expect(groundLevel([cover, middle], 1, 0.9).level).toBe(0);
  });

  it('is off in the middle of the story, where the wake still follows the lead', () => {
    expect(groundLevel([cover, middle, middle], 2, 0.5)).toEqual({
      level: 0,
      light: 0,
      wake: 1,
      rest: false,
    });
  });

  it('stays off for the finale, leaving the ground to the cover alone', () => {
    expect(groundLevel([cover, middle, finale], 2, 0.5)).toEqual({ level: 0, light: 0, wake: 1, rest: false });
    expect(groundLevel([cover, middle, finale], 2, 1).level).toBe(0);
  });

  it('clears with the stage when the next frame clears it', () => {
    const clearing: FrameStage = { ...middle, scene: 'cleared' };
    expect(groundLevel([cover, clearing], 1, 0.1).wake).toBeGreaterThan(0);
    expect(groundLevel([cover, clearing], 1, 0.5)).toMatchObject({ level: 0, light: 0, wake: 0 });
  });
});
