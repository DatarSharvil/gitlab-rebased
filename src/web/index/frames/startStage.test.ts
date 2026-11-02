import { describe, expect, it } from 'vitest';
import { frameIndex, marksOf, storyStages, textsOf, trespassingMarks, VIEWPORTS } from '../../testing/stage';
import { STONE, TANUKI_ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import { ART, artPixel, type StageMark, stageGeometry } from '../stage';
import { headOnScreen, roadXInRoom, roomOnScreen, stageMotion, worldOnScreen } from '../stageTween';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { campfireOf, gatePixels, shortTitle, smokePixels, startStage, TITLE_CHARS } from './startStage';

const merged = { firstMergedOn: '2026-01-16', firstMergedTitle: 'Fix typo in contributor onboarding docs' };

const pixelsOf = (marks: StageMark[]) => marks.filter((mark) => mark.kind === 'pixels');

describe('the start’s stage', () => {
  it('stands a gate and a smoking campfire on the road, under the first merge request and its title', () => {
    const stage = startStage(merged);
    expect(pixelsOf(marksOf(stage))).toHaveLength(3);
    expect(textsOf(stage)).toEqual(['First merge request', 'Fix typo in contributor onboarding docs']);
  });

  it('builds the gate from shaded stone blocks under a keystone', () => {
    const shades = new Set(gatePixels().map((pixel) => pixel.colour.join()));
    expect(shades.size).toBeGreaterThanOrEqual(3);
    const underLintel = gatePixels().filter((pixel) => pixel.y === -6);
    expect(underLintel).toHaveLength(6);
  });

  it('lets smoke rise above the fire and fade as it climbs', () => {
    const smoke = smokePixels(0);
    expect(smoke.every((puff) => puff.y < -12)).toBe(true);
    const climbing = [...smoke].sort((a, b) => b.y - a.y);
    expect(climbing.at(-1)?.alpha).toBeLessThan(climbing[0]?.alpha ?? 0);
    expect(smokePixels(0)).toEqual(smokePixels(0));
    expect(smokePixels(1)).not.toEqual(smokePixels(0));
  });

  it('lights its fire and glow as the room arrives', () => {
    const glow = (arrive: number) => marksOf(startStage(merged), { arrive }).find((mark) => mark.kind === 'glow');
    expect(glow(0)?.alpha).toBe(0);
    expect(glow(1)?.alpha).toBeGreaterThan(0.5);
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

  it('keeps the gate and its fire, with no label, for a year with nothing merged', () => {
    const stage = startStage(EDGE_CASES.nothingMerged);
    expect(pixelsOf(marksOf(stage))).toHaveLength(3);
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
          expect(mark.y + dot.y * ART).toBeLessThanOrEqual(ROAD_LEVEL + 4);
        }
      }
    }
  });

  it('lights its campfire on the road’s first spot, where the lead block lands at every size', () => {
    const { figures } = FIXTURES.guardian;
    const stages = storyStages(figures);
    const index = frameIndex(figures, 'start');
    for (const { width, height } of VIEWPORTS) {
      const geometry = stageGeometry(width, height);
      const motion = stageMotion(stages, index, 1, geometry, true);
      const origin = roomOnScreen(motion, index, stages[index], geometry);
      const roadX = roadXInRoom(motion, index, stages[index], geometry);
      const fire = (stages[index] ? marksOf(stages[index], { roadX }) : []).find(
        (mark) => mark.kind === 'pixels' && mark.colour === TANUKI_ORANGE,
      );
      const campfire = motion.walk && campfireOf(motion.walk.world);
      const landing = motion.walk && campfire && worldOnScreen(motion.walk, geometry, campfire);
      expect(landing).toEqual(headOnScreen(motion, geometry));
      expect(Math.abs((origin?.x ?? 0) + (fire?.x ?? 0) * geometry.unit - (landing?.x ?? 99))).toBeLessThan(1);
      const base = (origin?.y ?? 0) + (fire?.y ?? 0) * geometry.unit - (landing?.y ?? 0);
      expect(base).toBeGreaterThanOrEqual(0);
      expect(base).toBeLessThan(5 * artPixel(geometry));
    }
  });

  it('stands the gate across the road below the fire, so the road runs out through it', () => {
    const marks = marksOf(startStage(merged), { roadX: -9 });
    const gate = marks.find((mark) => mark.kind === 'pixels' && mark.colour === STONE.face && mark.pixels.length > 20);
    const xs = gate?.kind === 'pixels' ? gate.pixels.map(({ x }) => x) : [];
    const middle = (gate?.x ?? 0) + ((Math.min(...xs) + Math.max(...xs) + 1) / 2) * ART;
    expect(middle).toBeCloseTo(-9, 0);
    expect(gate?.y).toBeGreaterThan(ROAD_LEVEL);
  });

  it('writes the first merge request beside the fire, clear of the road and the copy, at every size', () => {
    const labels = (mark: StageMark) => mark.kind === 'text';
    expect(trespassingMarks(FIXTURES.maximum.figures, 'start', labels)).toEqual({});
    expect(trespassingMarks(FIXTURES.guardian.figures, 'start', labels)).toEqual({});
  });
});
