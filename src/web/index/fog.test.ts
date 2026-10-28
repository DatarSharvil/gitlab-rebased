import { describe, expect, it } from 'vitest';
import { fogOf, lightAt, STEP } from './fog';
import { blankPageStage } from './frames/blankPageStage';
import { coverStage } from './frames/coverStage';
import { finaleStage } from './frames/finaleStage';
import { liftedStage } from './frames/liftedStage';
import { multiplyStage } from './frames/multiplyStage';
import { yourCardStage } from './frames/yourCardStage';
import { type FrameStage, stageCells, stageGeometry } from './stage';
import { settledCells, stageMotion } from './stageTween';

const CELLS = stageCells(40);
const COVER = coverStage(CELLS);
const BLANK_PAGE = blankPageStage(CELLS);
const MULTIPLY = multiplyStage(CELLS, { totalMergedMRs: 40, monthlyMerges: Array(12).fill(3) });
const LIFTED = liftedStage(CELLS, 12, null);
const STAGES: FrameStage[] = [COVER, BLANK_PAGE, MULTIPLY, LIFTED, yourCardStage(LIFTED)];
const DESKTOP = stageGeometry(1440, 900);
const PHONE = stageGeometry(390, 844);

const fogAt = (frame: number, progress: number, geometry = DESKTOP, still = false) =>
  fogOf(
    STAGES,
    frame,
    progress,
    geometry,
    stageMotion(STAGES, STAGES.map(settledCells), frame, progress, geometry, still),
  );

const levelAt = (fog: ReturnType<typeof fogAt>, x: number, y: number) => lightAt(fog.lights, x, y).level;

describe('fogOf', () => {
  it('leaves the cover to its own ground', () => {
    expect(fogAt(0, 0.5).level).toBe(0);
  });

  it('comes in as the cover’s ground goes, then holds', () => {
    expect(fogAt(1, 0).level).toBe(0);
    expect(fogAt(1, 0.4).level).toBeGreaterThan(0);
    expect(fogAt(1, 1).level).toBe(1);
    expect(fogAt(3, 0.2).level).toBe(1);
  });

  it('lights the landed room at the stage’s side, with fog all round it', () => {
    const fog = fogAt(2, 1);
    expect(levelAt(fog, DESKTOP.left, DESKTOP.middle)).toBe(1);
    expect(levelAt(fog, DESKTOP.right, DESKTOP.middle)).toBe(0);
    expect(levelAt(fog, DESKTOP.left, 0)).toBeLessThan(0.2);
    expect(fog.through).toBeLessThan(0.3);
  });

  it('closes the room left behind and opens the next only once the lead block arrives', () => {
    const early = fogAt(3, 0.2);
    const walking = fogAt(3, 0.45);
    const landed = fogAt(3, 1);
    expect(levelAt(early, DESKTOP.left, DESKTOP.middle)).toBeGreaterThan(0.5);
    expect(levelAt(walking, DESKTOP.left, DESKTOP.middle)).toBe(0);
    expect(levelAt(walking, DESKTOP.right, DESKTOP.middle)).toBeLessThan(
      levelAt(landed, DESKTOP.right, DESKTOP.middle),
    );
  });

  it('carries a warm pool of light on the lead block as it walks', () => {
    const fog = fogAt(3, 0.35);
    const lantern = fog.lights.find(({ warm }) => warm);
    expect(lantern).toBeDefined();
    if (!lantern) return;
    expect(lightAt(fog.lights, lantern.x, lantern.y).warm).toBeGreaterThan(0.8);
    expect(lantern.rx).toBeLessThan(DESKTOP.unit * 6);
  });

  it('crossfades between backdrops over the hop, and steps the backdrop on with every frame', () => {
    expect(fogAt(3, 0).blend).toBe(0);
    expect(fogAt(3, 1)).toMatchObject({ from: 'forest', to: 'void', blend: 1, step: 3 * STEP });
    expect(fogAt(2, 0.3).step).toBeGreaterThan(STEP);
  });

  it('fades away with the ground as your card clears the stage', () => {
    expect(fogAt(4, 0).level).toBe(1);
    expect(fogAt(4, 1).level).toBe(0);
    expect(fogAt(4, 1).to).toBe('void');
  });

  it('lifts the fog whole at the finale, and closes it again scrolling back', () => {
    const FINALE = finaleStage(LIFTED);
    const story: FrameStage[] = [COVER, BLANK_PAGE, LIFTED, FINALE, yourCardStage(FINALE)];
    const at = (frame: number, progress: number) =>
      fogOf(
        story,
        frame,
        progress,
        DESKTOP,
        stageMotion(story, story.map(settledCells), frame, progress, DESKTOP, false),
      );
    const corners = (fog: ReturnType<typeof at>) =>
      [
        [0, 0],
        [DESKTOP.width, 0],
        [0, DESKTOP.height],
        [DESKTOP.width, DESKTOP.height],
      ].map(([x = 0, y = 0]) => levelAt(fog, x, y));

    expect(at(3, 0.1).through).toBeLessThan(0.3);
    expect(Math.max(...corners(at(3, 0.1)))).toBeLessThan(0.5);
    expect(at(3, 0.1).floor).toBeGreaterThan(0.9);
    expect(at(3, 1)).toMatchObject({ through: 1, floor: 0, to: 'stars' });
    expect(Math.min(...corners(at(3, 1)))).toBe(1);
    expect(at(4, 0.2)).toMatchObject({ through: 1 });
    expect(Math.min(...corners(at(4, 0.2)))).toBe(1);
  });

  it('lights the whole room at once under reduced motion', () => {
    const fog = fogAt(3, 0.3, DESKTOP, true);
    expect(levelAt(fog, DESKTOP.right, DESKTOP.middle)).toBe(1);
    expect(fog.blend).toBe(1);
  });

  it('centres the room under the copy on a phone, taller than it is wide', () => {
    const [room] = fogAt(2, 1, PHONE).lights;
    expect(room).toMatchObject({ x: PHONE.width / 2, y: PHONE.middle });
    expect(room?.ry ?? 0).toBeGreaterThan(room?.rx ?? 0);
  });
});
