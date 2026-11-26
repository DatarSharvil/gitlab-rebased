import { describe, expect, it } from 'vitest';
import { pinnedLabels } from './labelPlacement';

const frame = { top: 64, bottom: 656 };
const label = (id: string, x: number, y = 300) => ({ id, x, y, width: 120, height: 18 });

describe('the labels pinned above passed objects', () => {
  it('sits each centred on its object, its bottom on the object’s top', () => {
    expect(pinnedLabels([label('a', 400)], [], frame, 0)).toEqual(new Map([['a', { left: 340, top: 282 }]]));
  });

  it('lifts a label one row where it would cover its neighbour', () => {
    const placed = pinnedLabels([label('a', 400), label('b', 460)], [], frame, 400);

    expect(placed.get('a')).toEqual({ left: 340, top: 282 });
    expect(placed.get('b')).toEqual({ left: 400, top: 258 });
  });

  it('drops the label farther from the runner when neither row is free', () => {
    const placed = pinnedLabels([label('a', 400), label('b', 420), label('c', 440)], [], frame, 445);

    expect([...placed.keys()].sort()).toEqual(['b', 'c']);
  });

  it('drops a label that would cover the caption or the runner', () => {
    const caption = { left: 300, right: 520, top: 220, bottom: 310 };

    expect(pinnedLabels([label('a', 400)], [caption], frame, 0).size).toBe(0);
  });

  it('drops a label that would rise above the HUD or sink onto the touch pad', () => {
    expect(pinnedLabels([label('a', 400, 70), label('b', 900, 700)], [], frame, 0).size).toBe(0);
  });

  it('keeps a label partly past a side of the screen, so it slides off with the level', () => {
    expect(pinnedLabels([label('a', 10)], [], frame, 0).get('a')).toEqual({ left: -50, top: 282 });
  });
});
