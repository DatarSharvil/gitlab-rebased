import { describe, expect, it } from 'vitest';
import { coverStage } from './frames/coverStage';
import { yourCardStage } from './frames/yourCardStage';
import { artPixel, type FrameStage, type GridPoint, type StageGeometry, stageGeometry } from './stage';
import { headOnScreen, roomOnScreen, stageMotion, worldOnScreen } from './stageTween';
import { pinnedStage } from './timeline';
import { HORIZON, worldOf } from './world';

const room = (side: FrameStage['side'], road = 5): FrameStage => ({ label: 'a room', side, road });
const QUESTION: FrameStage = { label: '', side: 'right' };
const STAGES = [coverStage(), room('right'), room('left'), room('right'), QUESTION, yourCardStage()];
const DESKTOP = stageGeometry(1440, 900);
const PHONE = stageGeometry(390, 844);
const LANDING = pinnedStage(0.6);

const motionAt = (frame: number, progress: number, still = false, geometry = DESKTOP) =>
  stageMotion(STAGES, frame, progress, geometry, still);

describe('the walk', () => {
  it.each([
    [1280, 720],
    [1440, 900],
    [390, 844],
    [360, 640],
  ])('opens on the sky at %ix%i, the horizon low on the screen and the lead block a star above it', (width, height) => {
    const geometry = stageGeometry(width, height);
    const cover = motionAt(0, 0, false, geometry);
    const walk = cover.walk;
    if (!walk) throw new Error('the cover has no camera');
    const horizon = worldOnScreen(walk, geometry, { x: 0, y: HORIZON }).y;
    const star = headOnScreen(cover, geometry);
    expect(horizon / height).toBeGreaterThan(0.75);
    expect(horizon / height).toBeLessThan(0.95);
    expect(star?.y).toBeGreaterThan(0);
    expect(star?.y).toBeLessThan(horizon);
    expect(star?.x).toBeGreaterThan(width / 2);
    expect(star?.x).toBeLessThan(width);
    expect(cover.head?.alpha).toBe(1);
  });

  it('brings the lead block down out of the sky to the campfire as the reader leaves the cover', () => {
    const progresses = [0, 0.1, 0.2, 0.3, 0.4, 0.5, LANDING];
    for (const geometry of [DESKTOP, PHONE]) {
      const fire = worldOf(STAGES, geometry.width).roadX(320);
      const steps = progresses.map((progress) => motionAt(1, progress, false, geometry));
      expect(steps[0]?.head?.y).toBeLessThan(HORIZON);
      for (const [index, { head }] of steps.entries()) {
        expect(head?.y).toBeGreaterThanOrEqual(steps[index - 1]?.head?.y ?? 0);
        const at = headOnScreen(steps[index] ?? steps[0], geometry);
        expect(at?.y).toBeGreaterThan(0);
        expect(at?.y).toBeLessThan(geometry.height);
      }
      expect(steps.at(-1)?.walk).toMatchObject({ camera: 320, headRow: 320 });
      expect(steps.at(-1)?.head).toEqual({ x: fire, y: 320, alpha: 1 });
    }
  });

  it('lays the lead block at the campfire under reduced motion, with no descent', () => {
    expect(motionAt(1, 0, true).walk).toMatchObject({ headRow: 320, camera: 320 });
    expect(motionAt(1, 0, true).head).toEqual({ x: 137, y: 320, alpha: 1 });
  });

  it('opens a sky with no road after it on the sky alone, with no lead block', () => {
    const sky = stageMotion([coverStage()], 0, 0, DESKTOP, false);
    expect(sky.walk?.camera).toBeLessThan(HORIZON);
    expect(sky.head).toBeUndefined();
  });

  it('fades the road in on a first room with no cover before it, the camera and its head already at the room’s row', () => {
    const arriving = stageMotion([undefined, ...STAGES.slice(1)], 1, 0.2, DESKTOP, false);
    expect(arriving.walk).toMatchObject({ headRow: 320, camera: 320 });
    expect(arriving.head?.alpha).toBeGreaterThan(0);
    expect(arriving.head?.alpha).toBeLessThan(1);
  });

  it('walks down from one room’s row to the next, never back up', () => {
    const steps = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 1].map((progress) => motionAt(2, progress).walk?.headRow ?? 0);
    expect(steps[0]).toBe(320);
    expect(steps.at(-1)).toBe(430);
    for (let index = 1; index < steps.length; index++)
      expect(steps[index]).toBeGreaterThanOrEqual(steps[index - 1] ?? 0);
  });

  it.each([
    ['a wide screen', DESKTOP, [137, 103, 137]],
    ['a phone', PHONE, [9, 9, 9]],
  ] as const)(
    'lands the camera and the lead block on each room’s row on %s, the block on the road',
    (_, geometry, x) => {
      const landed = [1, 2, 3].map((frame) => {
        const { walk, head } = motionAt(frame, LANDING, false, geometry);
        return { camera: walk?.camera, headRow: walk?.headRow, head };
      });
      expect(landed).toEqual([
        { camera: 320, headRow: 320, head: { x: x[0], y: 320, alpha: 1 } },
        { camera: 430, headRow: 430, head: { x: x[1], y: 430, alpha: 1 } },
        { camera: 540, headRow: 540, head: { x: x[2], y: 540, alpha: 1 } },
      ]);
    },
  );

  it('lands as surely in the climb’s longer section', () => {
    expect(motionAt(2, pinnedStage(0.6, 1.6)).walk).toMatchObject({ camera: 430, headRow: 430 });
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
  ])('centres each room on the full width of a %ipx phone, the road’s lane left of it', (width, height) => {
    const geometry = stageGeometry(width, height);
    for (const frame of [1, 2, 3]) {
      const motion = motionAt(frame, LANDING, false, geometry);
      const road = headOnScreen(motion, geometry)?.x ?? Number.NaN;
      const art = roomOnScreen(motion, frame, { ...room('right'), reach: 12 }, geometry)?.x ?? Number.NaN;
      expect(Math.abs(art - width / 2)).toBeLessThanOrEqual(worldOf(STAGES, width).cell / 2);
      expect(road).toBeLessThan(width * 0.13);
    }
  });

  it('lays the lead block at its room under reduced motion, with no travel', () => {
    expect(motionAt(2, 0.3, true).walk).toMatchObject({ headRow: 430, camera: 430 });
    expect(motionAt(2, 0.3, true).head).toEqual({ x: 103, y: 430, alpha: 1 });
  });

  it('ends the road in the last room, fading it out over the blank stage after', () => {
    const leaving = motionAt(4, 0.3);
    expect(leaving.walk).toMatchObject({ headRow: 540, camera: 540 });
    expect(leaving.head?.alpha).toBeLessThan(1);
    expect(motionAt(4, 1).head).toBeUndefined();
    expect(motionAt(5, 1)).toMatchObject({ walk: undefined, head: undefined });
  });

  describe('the lead block’s rest on each room’s focus', () => {
    const focused = (side: FrameStage['side'], focus: FrameStage['focus']): FrameStage => ({ ...room(side), focus });
    const FOCI = [
      coverStage(),
      focused('right', () => ({ x: -2, y: 1, art: { x: 1, y: -6 } })),
      focused('left', () => ({ x: 3, y: -2 })),
      focused('right', ({ roadX = 0 }) => ({ x: roadX, y: 5 })),
      QUESTION,
      yourCardStage(),
    ];
    const at = (frame: number, progress: number, geometry: StageGeometry, still = false) =>
      stageMotion(FOCI, frame, progress, geometry, still);
    const onScreen = (frame: number, progress: number, geometry: StageGeometry, still = false) =>
      headOnScreen(at(frame, progress, geometry, still), geometry) ?? { x: Number.NaN, y: Number.NaN };
    const focusOnScreen = (frame: number, geometry: StageGeometry, still = false): GridPoint => {
      const motion = at(frame, LANDING, geometry, still);
      const origin = roomOnScreen(motion, frame, FOCI[frame], geometry) ?? { x: Number.NaN, y: Number.NaN };
      const world = motion.walk?.world;
      const road = (world?.roadX(world.rooms[frame]?.row ?? 0) ?? 0) * (world?.cell ?? 0);
      const roadX = (road - origin.x) / geometry.unit;
      const point = FOCI[frame]?.focus?.({ roadX }) ?? { x: 0, y: 0 };
      const pixel = artPixel(geometry);
      return {
        x: origin.x + point.x * geometry.unit + (point.art?.x ?? 0) * pixel,
        y: origin.y + point.y * geometry.unit + (point.art?.y ?? 0) * pixel,
      };
    };
    const GEOMETRIES = [stageGeometry(1440, 1024), stageGeometry(390, 844)] as const;

    it.each(GEOMETRIES)('lands the lead block on each room’s focus at $width×$height', (geometry) => {
      for (const frame of [1, 2, 3]) {
        const head = onScreen(frame, LANDING, geometry);
        const focus = focusOnScreen(frame, geometry);
        expect(head.x).toBeCloseTo(focus.x, 5);
        expect(head.y).toBeCloseTo(focus.y, 5);
      }
    });

    it('rests on the focus through the room’s action, until the next frame’s walk begins', () => {
      for (const progress of [LANDING, 0.9, 1])
        expect(onScreen(2, progress, DESKTOP)).toEqual(onScreen(2, LANDING, DESKTOP));
      const leaving = onScreen(3, 0, DESKTOP);
      const resting = onScreen(2, 1, DESKTOP);
      expect(leaving.x).toBeCloseTo(resting.x, 5);
      expect(leaving.y).toBeCloseTo(resting.y, 5);
    });

    it('returns to the road between rooms, walking it down to the next room', () => {
      for (const geometry of GEOMETRIES) {
        for (const progress of [0.25, 0.3, 0.35, 0.4]) {
          const { head, walk } = at(2, progress, geometry);
          expect(head?.x).toBe(walk?.world.roadX(head?.y ?? 0));
          expect(head?.y).toBeGreaterThan(320);
          expect(head?.y).toBeLessThan(430);
        }
      }
    });

    it('places the lead block on the focus at once under reduced motion', () => {
      for (const progress of [0, 0.3]) {
        const head = onScreen(2, progress, DESKTOP, true);
        const focus = focusOnScreen(2, DESKTOP, true);
        expect(head.x).toBeCloseTo(focus.x, 5);
        expect(head.y).toBeCloseTo(focus.y, 5);
      }
    });

    it('rests on a focus on the road itself, so many rows past the room’s', () => {
      const bridge = [coverStage(), room('right'), { ...room('left'), focus: () => ({ x: 0, y: -4, road: true }) }];
      for (const geometry of GEOMETRIES) {
        const { head, walk } = stageMotion(bridge, 2, LANDING, geometry, false);
        expect(head).toEqual({ x: walk?.world.roadX(426), y: 426, alpha: 1 });
      }
    });

    it('keeps the lead block on the road in a room with no focus', () => {
      expect(stageMotion(STAGES, 2, LANDING, DESKTOP, false).head).toEqual({ x: 103, y: 430, alpha: 1 });
    });
  });
});
