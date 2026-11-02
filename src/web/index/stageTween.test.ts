import { describe, expect, it } from 'vitest';
import { coverStage } from './frames/coverStage';
import { yourCardStage } from './frames/yourCardStage';
import { type FrameStage, STAGE_HALF, type StageGeometry, stageGeometry } from './stage';
import { headOnScreen, roomOnScreen, stageMotion } from './stageTween';
import { pinnedStage } from './timeline';

const room = (side: FrameStage['side'], road = 5): FrameStage => ({ label: 'a room', side, road });
const QUESTION: FrameStage = { label: '', side: 'right' };
const STAGES = [coverStage(), room('right'), room('left'), room('right'), QUESTION, yourCardStage()];
const DESKTOP = stageGeometry(1440, 900);
const PHONE = stageGeometry(390, 844);
const LANDING = pinnedStage(0.6);

const motionAt = (frame: number, progress: number, still = false, geometry = DESKTOP) =>
  stageMotion(STAGES, frame, progress, geometry, still);

describe('the walk', () => {
  it('has no road on the cover', () => {
    expect(motionAt(0, 1)).toMatchObject({ walk: undefined, head: undefined });
  });

  it('fades the road in on the first room, the camera and its head already at the room’s row', () => {
    const arriving = motionAt(1, 0.2);
    expect(arriving.walk).toMatchObject({ walker: 230, camera: 230 });
    expect(arriving.head?.alpha).toBeGreaterThan(0);
    expect(arriving.head?.alpha).toBeLessThan(1);
  });

  it('walks down from one room’s row to the next, never back up', () => {
    const steps = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 1].map((progress) => motionAt(2, progress).walk?.walker ?? 0);
    expect(steps[0]).toBe(230);
    expect(steps.at(-1)).toBe(340);
    for (let index = 1; index < steps.length; index++)
      expect(steps[index]).toBeGreaterThanOrEqual(steps[index - 1] ?? 0);
  });

  it.each([
    ['a wide screen', DESKTOP, [137, 103, 137]],
    ['a phone', PHONE, [11, 11, 11]],
  ] as const)(
    'lands the camera and the lead block on each room’s row on %s, the block on the road',
    (_, geometry, x) => {
      const landed = [1, 2, 3].map((frame) => {
        const { walk, head } = motionAt(frame, LANDING, false, geometry);
        return { camera: walk?.camera, walker: walk?.walker, head };
      });
      expect(landed).toEqual([
        { camera: 230, walker: 230, head: { x: x[0], y: 230, alpha: 1 } },
        { camera: 340, walker: 340, head: { x: x[1], y: 340, alpha: 1 } },
        { camera: 450, walker: 450, head: { x: x[2], y: 450, alpha: 1 } },
      ]);
    },
  );

  it('lands as surely in the climb’s longer section', () => {
    expect(motionAt(2, pinnedStage(0.6, 1.6)).walk).toMatchObject({ camera: 340, walker: 340 });
  });

  it('keeps the lead block on the screen while the camera glides after it', () => {
    for (const geometry of [DESKTOP, PHONE]) {
      for (const progress of [0, 0.1, 0.2, 0.3, 0.4, 0.5]) {
        const motion = motionAt(2, progress, false, geometry);
        const at = headOnScreen(motion, geometry);
        expect(at?.y).toBeGreaterThan(0);
        expect(at?.y).toBeLessThan(geometry.height);
      }
    }
  });

  it('brings each room up from below to stand its road on the camera’s line', () => {
    const below = (progress: number, geometry: StageGeometry) =>
      (roomOnScreen(motionAt(2, progress, false, geometry), 2, STAGES[2], geometry)?.y ?? 0) +
      5 * geometry.unit -
      geometry.middle;
    expect(below(0, DESKTOP)).toBeCloseTo(110 * 6);
    expect(below(1, DESKTOP)).toBeCloseTo(0);
    expect(below(0, PHONE)).toBeCloseTo(110 * 5);
    expect(below(1, PHONE)).toBeCloseTo(0);
  });

  it('places each room at its own side, never moving sideways', () => {
    const x = (frame: number, index: number, progress: number) =>
      roomOnScreen(motionAt(frame, progress), index, STAGES[index], DESKTOP)?.x;
    expect([x(2, 1, 0.3), x(2, 2, 0.3), x(2, 2, 1)]).toEqual([173 * 6, 67 * 6, 67 * 6]);
  });

  it.each([
    [390, 844],
    [360, 640],
    [767, 1024],
  ])('sits each room right of the road and on the screen on a %ipx phone', (width, height) => {
    const geometry = stageGeometry(width, height);
    for (const frame of [1, 2, 3]) {
      const motion = motionAt(frame, LANDING, false, geometry);
      const road = headOnScreen(motion, geometry)?.x ?? Number.NaN;
      const art = roomOnScreen(motion, frame, STAGES[frame], geometry)?.x ?? Number.NaN;
      expect(art - STAGE_HALF * geometry.unit).toBeGreaterThan(road + 8);
      expect(art + STAGE_HALF * geometry.unit).toBeLessThanOrEqual(width);
    }
  });

  it('lays the lead block at its room under reduced motion, with no travel', () => {
    expect(motionAt(2, 0.3, true).walk).toMatchObject({ walker: 340, camera: 340 });
    expect(motionAt(2, 0.3, true).head).toEqual({ x: 103, y: 340, alpha: 1 });
  });

  it('ends the road in the last room, fading it out over the blank stage after', () => {
    const leaving = motionAt(4, 0.3);
    expect(leaving.walk).toMatchObject({ walker: 450, camera: 450 });
    expect(leaving.head?.alpha).toBeLessThan(1);
    expect(motionAt(4, 1).head).toBeUndefined();
    expect(motionAt(5, 1)).toMatchObject({ walk: undefined, head: undefined });
  });
});
