import { describe, expect, it } from 'vitest';
import { focusAt, marksOf, textsOf, trespassingMarks } from '../../testing/stage';
import { FIXTURES } from '../figureFixtures';
import { BG, INK } from '../palette';
import { ART, type StageMark } from '../stage';
import type { Rhythm } from './meadowFrame';
import { MEADOW_INKS } from './meadowGround';
import { meadowStage } from './meadowStage';

const RHYTHMS: Rhythm[] = ['morning', 'afternoon', 'evening', 'steady', 'new'];

const labelAlpha = (rhythm: Rhythm, text: string) =>
  marksOf(meadowStage(rhythm)).find((mark) => mark.kind === 'text' && mark.text === text)?.alpha;

const creaturesOf = (rhythm: Rhythm, time = 0) =>
  (meadowStage(rhythm).marks?.({ arrive: 1, action: 1, time, head: 0 }) ?? []).flatMap((mark) =>
    mark.kind === 'pixels' ? [mark] : [],
  );

const groundOf = (rhythm: Rhythm) =>
  (meadowStage(rhythm).scenery?.({ arrive: 1, action: 1, time: 0, head: 0 }) ?? []).flatMap((mark) =>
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

  it('sets a dark glade in a field of grass and flowers, with wooden fences by the road', () => {
    const [ground, fences] = groundOf('new');
    expect(ground?.pixels.some(({ colour }) => colour === BG)).toBe(true);
    expect(ground?.pixels.some(({ colour }) => colour === MEADOW_INKS.new.blade)).toBe(true);
    expect(ground?.pixels.some(({ colour }) => colour === MEADOW_INKS.new.petal)).toBe(true);
    expect(fences?.pixels.every(({ colour }) => colour === MEADOW_INKS.new.wood)).toBe(true);
    expect(fences?.pixels.every(({ y }) => y < 0)).toBe(true);
  });

  it('keeps the glade clear of grass where the creatures live', () => {
    const [ground] = groundOf('morning');
    const grassy = ground?.pixels.filter(({ colour }) => colour !== BG) ?? [];
    expect(grassy.some(({ x, y }) => Math.abs(x) < 25 && y > -46 && y < -18)).toBe(false);
  });

  it('cuts the glade square, out to its corners', () => {
    const [ground] = groundOf('morning');
    const bare = new Set(ground?.pixels.filter(({ colour }) => colour === BG).map(({ x, y }) => `${x},${y}`));
    for (const corner of ['-31,-52', '31,-52', '-28,-10', '28,-10']) expect(bare).toContain(corner);
  });

  it('tints the field by the busiest part of the day', () => {
    const grassOf = (rhythm: Rhythm) => groundOf(rhythm)[0]?.pixels.find(({ colour }) => colour !== BG)?.colour;
    expect(grassOf('morning')).not.toEqual(grassOf('afternoon'));
    expect(grassOf('evening')).not.toEqual(grassOf('afternoon'));
    expect(groundOf('steady')).toEqual(groundOf('afternoon'));
  });

  it('lights a soft glow round each awake firefly and none round resting ones', () => {
    const glowsOf = (rhythm: Rhythm) =>
      (meadowStage(rhythm).marks?.({ arrive: 1, action: 1, time: 0, head: 0 }) ?? []).filter(
        (mark) => mark.kind === 'glow',
      );
    expect(glowsOf('evening')).toHaveLength(5);
    expect(glowsOf('steady')).toHaveLength(5);
    expect(glowsOf('morning')).toEqual([]);
  });

  it('keeps the awake creatures moving with time and the resting ones still', () => {
    expect(creaturesOf('steady', 3)).not.toEqual(creaturesOf('steady', 0));
    expect(creaturesOf('new', 3)).toEqual(creaturesOf('new', 0));
    expect(creaturesOf('steady', 0)).toEqual(creaturesOf('steady', 0));
  });

  it('shows no creature before the room’s action begins', () => {
    expect(meadowStage('steady').marks?.({ arrive: 1, action: 0, time: 0, head: 0 })).toEqual([]);
  });

  it('stays within the room', () => {
    for (const rhythm of RHYTHMS) {
      const stage = meadowStage(rhythm);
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

  it.each(Object.keys(FIXTURES) as (keyof typeof FIXTURES)[])(
    'sits beside the road, clear of it and of the copy, at every size, for %s',
    (fixture) => {
      expect(trespassingMarks(FIXTURES[fixture].figures, 'meadow')).toEqual({});
    },
  );
});

describe('the meadow’s focus', () => {
  it.each([
    ['morning', 'Morning'],
    ['afternoon', 'Afternoon'],
    ['evening', 'Evening'],
    ['steady', 'Afternoon'],
    ['new', 'Afternoon'],
  ] as const)('rests the lead block on the lead creature of a %s reader, above its label', (rhythm, label) => {
    const stage = meadowStage(rhythm);
    const name = marksOf(stage).find((mark) => mark.kind === 'text' && mark.text === label);
    const focus = focusAt(stage);
    expect(Math.abs((focus?.x ?? 99) - (name?.x ?? 0))).toBeLessThan(2.5);
    expect(focus?.y).toBeLessThan((name?.y ?? 0) - 4);
  });
});
