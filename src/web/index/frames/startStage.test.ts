import { describe, expect, it } from 'vitest';
import { marksOf, textsOf } from '../../testing/stage';
import { ROAD_LEVEL } from '../road';
import { ART, type StageMark } from '../stage';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { shortTitle, startStage, TITLE_CHARS } from './startStage';

const merged = { firstMergedOn: '2026-01-16', firstMergedTitle: 'Fix typo in contributor onboarding docs' };

const pixelsOf = (marks: StageMark[]) => marks.filter((mark) => mark.kind === 'pixels');

describe('the start’s stage', () => {
  it('stands a gate and a campfire on the road, under the first merge request and its title', () => {
    const stage = startStage(merged);
    expect(pixelsOf(marksOf(stage))).toHaveLength(2);
    expect(textsOf(stage)).toEqual(['First merge request', 'Fix typo in contributor onboarding docs']);
  });

  it('keeps a place by the gate for the cover’s campfire, lighting its own once that fire lands', () => {
    const stage = startStage(merged);
    const glowing = (arrive: number) => marksOf(stage, { arrive }).filter((mark) => mark.kind === 'glow');
    expect(stage.hearth).toEqual({ x: expect.any(Number), y: ROAD_LEVEL });
    expect(pixelsOf(marksOf(stage, { arrive: 0.2 }))).toHaveLength(1);
    expect(glowing(0.2)).toEqual([]);
    expect(glowing(1)).toHaveLength(1);
    expect(startStage(EDGE_CASES.nothingMerged).hearth).toBeUndefined();
  });

  it('names no title it was not given, as for private work', () => {
    expect(textsOf(startStage({ ...merged, firstMergedTitle: null }))).toEqual(['First merge request']);
  });

  it('shortens a long title to fit the room', () => {
    const long = 'Rework the whole contribution calendar so each tile can carry its own day of work';
    expect(shortTitle(long).length).toBeLessThanOrEqual(TITLE_CHARS);
    expect(shortTitle(long).endsWith('…')).toBe(true);
    expect(shortTitle('Short')).toBe('Short');
  });

  it('leaves the gate alone, with no fire or label, for a year with nothing merged', () => {
    const stage = startStage(EDGE_CASES.nothingMerged);
    expect(pixelsOf(marksOf(stage))).toHaveLength(1);
    expect(textsOf(stage)).toEqual([]);
  });

  it('holds the fire still at time 0 and lets it flicker after', () => {
    const stage = startStage(merged);
    expect(marksOf(stage, { time: 0 })).toEqual(marksOf(stage, { time: 0 }));
    expect(marksOf(stage, { time: 1 })).not.toEqual(marksOf(stage, { time: 1.5 }));
  });

  it('keeps everything within the room', () => {
    const stage = startStage(FIXTURES.maximum.figures);
    for (const time of [0, 0.7, 2.3]) {
      for (const mark of marksOf(stage, { time })) {
        const dots = mark.kind === 'pixels' ? mark.pixels : [{ x: 0, y: 0 }];
        for (const dot of dots) {
          expect(Math.abs(mark.x + dot.x * ART)).toBeLessThanOrEqual(11);
          expect(mark.y + dot.y * ART).toBeGreaterThanOrEqual(-13);
          expect(mark.y + dot.y * ART).toBeLessThanOrEqual(ROAD_LEVEL + 1);
        }
      }
    }
  });
});
