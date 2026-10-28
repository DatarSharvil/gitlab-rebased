import { describe, expect, it } from 'vitest';
import { marksOf, textsOf } from '../../testing/stage';
import { INK } from '../palette';
import { ART, type StageMark } from '../stage';
import type { Rhythm } from './meadowFrame';
import { meadowStage } from './meadowStage';

const RHYTHMS: Rhythm[] = ['morning', 'afternoon', 'evening', 'steady', 'new'];

const labelAlpha = (rhythm: Rhythm, text: string) =>
  marksOf(meadowStage(rhythm)).find((mark) => mark.kind === 'text' && mark.text === text)?.alpha;

const creaturesOf = (rhythm: Rhythm, time = 0) =>
  (meadowStage(rhythm).marks?.({ arrive: 1, action: 1, time, walker: 0 }) ?? []).flatMap((mark) =>
    mark.kind === 'pixels' ? [mark] : [],
  );

const awakeIn = (rhythm: Rhythm) => {
  const marks = creaturesOf(rhythm);
  return [0, 1, 2].map((group) =>
    marks.slice(group * 5, group * 5 + 5).some((mark) => mark.pixels.some((pixel) => pixel.colour[0] > 180)),
  );
};

const reach = (mark: StageMark) => {
  if (mark.kind !== 'pixels') return [mark.x, mark.x, mark.y, mark.y];
  const xs = mark.pixels.map(({ x }) => mark.x + x * ART);
  const ys = mark.pixels.map(({ y }) => mark.y + y * ART);
  return [Math.min(...xs), Math.max(...xs) + ART, Math.min(...ys), Math.max(...ys) + ART];
};

describe('the meadow’s stage', () => {
  it('labels the three parts of the day above the road, the busiest in ink and the others dim', () => {
    expect(textsOf(meadowStage('morning'))).toEqual(['Morning', 'Afternoon', 'Evening']);
    expect(labelAlpha('morning', 'Morning')).toBe(1);
    expect(labelAlpha('morning', 'Evening')).toBeLessThan(0.5);
    expect(labelAlpha('evening', 'Evening')).toBe(1);
    const label = marksOf(meadowStage('afternoon')).find((mark) => mark.kind === 'text');
    expect(label?.colour).toEqual(INK);
    expect(label?.y).toBeLessThan(5);
  });

  it('wakes only the busiest part’s creatures, all three for a steady rhythm and none for a new one', () => {
    expect(awakeIn('morning')).toEqual([true, false, false]);
    expect(awakeIn('afternoon')).toEqual([false, true, false]);
    expect(awakeIn('evening')).toEqual([false, false, true]);
    expect(awakeIn('steady')).toEqual([true, true, true]);
    expect(awakeIn('new')).toEqual([false, false, false]);
  });

  it('keys the awake creatures, or says the whole day is alike', () => {
    expect(meadowStage('morning').key?.lines).toEqual(['Awake = your most active time of day']);
    expect(meadowStage('steady').key?.lines).toEqual(['All day, you stay active']);
    expect(meadowStage('new').key?.lines).toEqual(['All day, you stay active']);
  });

  it('puts a wooden fence by the road', () => {
    const scenery = meadowStage('new').scenery?.({ arrive: 1, action: 1, time: 0, walker: 0 }) ?? [];
    expect(scenery.filter((mark) => mark.kind === 'pixels')).toHaveLength(2);
  });

  it('keeps the awake creatures moving with time and the resting ones still', () => {
    expect(creaturesOf('steady', 3)).not.toEqual(creaturesOf('steady', 0));
    expect(creaturesOf('new', 3)).toEqual(creaturesOf('new', 0));
    expect(creaturesOf('steady', 0)).toEqual(creaturesOf('steady', 0));
  });

  it('shows no creature before the room’s action begins', () => {
    expect(meadowStage('steady').marks?.({ arrive: 1, action: 0, time: 0, walker: 0 })).toEqual([]);
  });

  it('stays within the room, on the left beside the copy', () => {
    for (const rhythm of RHYTHMS) {
      const stage = meadowStage(rhythm);
      expect(stage.side).toBe('left');
      for (const time of [0, 1.7, 5.2]) {
        for (const mark of marksOf(stage, { time })) {
          const [left, right, top, bottom] = reach(mark);
          expect(left).toBeGreaterThanOrEqual(-11);
          expect(right).toBeLessThanOrEqual(11);
          expect(top).toBeGreaterThanOrEqual(-13);
          expect(bottom).toBeLessThanOrEqual(9);
        }
      }
    }
  });
});
