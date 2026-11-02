import { describe, expect, it } from 'vitest';
import { fogOf, lightAt, STEP } from './fog';
import { coverStage } from './frames/coverStage';
import { yourCardStage } from './frames/yourCardStage';
import { type FrameStage, stageGeometry } from './stage';
import { stageMotion } from './stageTween';

const room = (side: FrameStage['side'], backdrop: FrameStage['backdrop']): FrameStage => ({
  label: 'a room',
  side,
  road: 5,
  backdrop,
});
const STAGES: FrameStage[] = [
  coverStage(),
  room('right', 'stars'),
  room('left', 'forest'),
  room('right', 'void'),
  yourCardStage(),
];
const DESKTOP = stageGeometry(1440, 900);
const PHONE = stageGeometry(390, 844);

const fogAt = (frame: number, progress: number, geometry = DESKTOP, still = false) =>
  fogOf(STAGES, frame, progress, geometry, stageMotion(STAGES, frame, progress, geometry, still));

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

  it('closes the room left behind and opens the next only once the walker arrives', () => {
    const early = fogAt(3, 0.2);
    const walking = fogAt(3, 0.45);
    const landed = fogAt(3, 1);
    expect(levelAt(early, DESKTOP.left, DESKTOP.middle)).toBeGreaterThan(0.5);
    expect(levelAt(walking, DESKTOP.left, DESKTOP.middle)).toBe(0);
    expect(levelAt(walking, DESKTOP.right, DESKTOP.middle)).toBeLessThan(
      levelAt(landed, DESKTOP.right, DESKTOP.middle),
    );
  });

  it('carries a warm pool of light on the walker as it walks', () => {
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

  it('lights the whole room at once under reduced motion', () => {
    const fog = fogAt(3, 0.3, DESKTOP, true);
    expect(levelAt(fog, DESKTOP.right, DESKTOP.middle)).toBe(1);
    expect(fog.blend).toBe(1);
  });

  it('lights the room right of the road under the copy on a phone, taller than it is wide', () => {
    const [lit] = fogAt(2, 1, PHONE).lights;
    expect(lit).toMatchObject({ x: PHONE.right, y: PHONE.middle });
    expect(lit?.ry ?? 0).toBeGreaterThan(lit?.rx ?? 0);
  });
});
