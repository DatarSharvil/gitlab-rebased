import { describe, expect, it } from 'vitest';
import { placed } from '../testing/stage';
import { COOL, PEACH } from './palette';
import { discLayout } from './stageLayouts';

const disc = (count: number) => placed({ place: discLayout(count) });

describe('the disc layout', () => {
  it('places nothing for a year with no merged work', () => {
    expect(disc(0)).toEqual([]);
  });

  it('puts the first cell at the centre', () => {
    expect(disc(1)).toEqual([{ x: 0, y: 0, scale: 1, alpha: 1, colour: [...COOL] }]);
  });

  it.each([39, 400])('gives each of %i cells its own grid point inside the stage’s reach', (count) => {
    const cells = disc(count);
    expect(cells).toHaveLength(count);
    expect(new Set(cells.map(({ x, y }) => `${x},${y}`)).size).toBe(count);
    expect(Math.max(...cells.map(({ x, y }) => Math.hypot(x, y)))).toBeLessThanOrEqual(13);
  });

  it('orders cells outward, so a cell keeps a like radius from one radially sorted layout to the next', () => {
    const radii = disc(400).map(({ x, y }) => Math.hypot(x, y));
    expect(radii).toEqual([...radii].sort((a, b) => a - b));
  });

  it('runs the colour from cool at the centre to peach at the rim', () => {
    const cells = disc(39);
    expect(cells[0]?.colour).toEqual([...COOL]);
    expect(cells[38]?.colour).toEqual([...PEACH]);
  });
});
