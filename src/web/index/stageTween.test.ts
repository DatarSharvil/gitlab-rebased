import { describe, expect, it } from 'vitest';
import { coverStage } from './frames/coverStage';
import { yourCardStage } from './frames/yourCardStage';
import { SPAN } from './road';
import { type FrameStage, stageGeometry } from './stage';
import { roomOffset, stageMotion } from './stageTween';

const room = (side: FrameStage['side'], road: number): FrameStage => ({ label: 'a room', side, road });
const STAGES = [coverStage(), room('right', 5), room('left', 7), room('right', 5), yourCardStage()];
const DESKTOP = stageGeometry(1440, 900);

const motionAt = (frame: number, progress: number, still = false) =>
  stageMotion(STAGES, frame, progress, DESKTOP, still);

describe('the walk', () => {
  it('has no road on the cover', () => {
    expect(motionAt(0, 1)).toMatchObject({ walk: undefined, head: undefined });
  });

  it('fades the road in on the first room, its head already where the room is', () => {
    const arriving = motionAt(1, 0.2);
    expect(arriving.walk?.walker).toBe(SPAN);
    expect(arriving.head?.alpha).toBeGreaterThan(0);
    expect(arriving.head?.alpha).toBeLessThan(1);
    expect(motionAt(1, 1).head).toEqual({ x: 0, y: 5, alpha: 1 });
  });

  it('walks forward one room’s span between rooms, never back', () => {
    const steps = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 1].map((progress) => motionAt(2, progress).walk?.walker ?? 0);
    expect(steps[0]).toBe(SPAN);
    expect(steps.at(-1)).toBe(2 * SPAN);
    for (let index = 1; index < steps.length; index++)
      expect(steps[index]).toBeGreaterThanOrEqual(steps[index - 1] ?? 0);
  });

  it('keeps the road’s head on the screen where it stood as the frame changes', () => {
    const left = motionAt(1, 1);
    const entered = motionAt(2, 0);
    const screen = (motion: typeof left) => motion.x + (motion.head?.x ?? 0) * DESKTOP.unit;
    expect(screen(entered)).toBeCloseTo(screen(left));
  });

  it('climbs to the next room’s road as its head crosses into it', () => {
    expect(motionAt(2, 0).head?.y).toBe(5);
    expect(motionAt(2, 1).head?.y).toBe(7);
  });

  it('settles each room’s art where its walker stands', () => {
    expect(roomOffset(motionAt(2, 1).walk, 2)).toBe(0);
    expect(roomOffset(motionAt(2, 0).walk, 2)).toBe(SPAN);
  });

  it('lays the whole road at once under reduced motion', () => {
    expect(motionAt(2, 0.3, true).head).toEqual({ x: 0, y: 7, alpha: 1 });
  });

  it('fades out leaving the last room, the card having no road', () => {
    const leaving = motionAt(4, 0.3);
    expect(leaving.walk?.walker).toBe(3 * SPAN);
    expect(leaving.head?.alpha).toBeLessThan(1);
    expect(motionAt(4, 1).head).toBeUndefined();
  });
});
