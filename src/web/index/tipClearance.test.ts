import { describe, expect, it } from 'vitest';
import { clearOfCaption, STEM } from './tipClearance';

const caption = { left: 50, right: 450, top: 90, bottom: 240 };
const tip = (y: number, x = 300) => ({ x, y, width: 300, height: 33 });

describe('a tip and the caption', () => {
  it('leaves a tip that already clears the caption where it is, stem and all', () => {
    expect(clearOfCaption(tip(330), caption)).toEqual({ y: 330, stem: STEM });
  });

  it('leaves a tip beside the caption where it is, however high it sits', () => {
    expect(clearOfCaption(tip(150, 700), caption)).toEqual({ y: 150, stem: STEM });
  });

  it('slides a tip that would cover the caption down to 8px below it, shortening the stem to keep the anchor', () => {
    const cleared = clearOfCaption(tip(305), caption);
    expect(cleared.y - 30 - 33).toBe(248);
    expect(cleared.y + cleared.stem - STEM).toBe(305);
  });

  it('drops the stem once the slide is longer than it, so the box sits below its anchor', () => {
    expect(clearOfCaption(tip(200), caption)).toEqual({ y: 311, stem: 0 });
  });

  it('treats a tip not yet laid out as crossing the caption, so its first frame clears it too', () => {
    expect(clearOfCaption({ x: 700, y: 200, width: Number.POSITIVE_INFINITY, height: 33 }, caption).y).toBe(311);
  });

  it('places a tip as before when there is no caption to clear', () => {
    expect(clearOfCaption(tip(100), undefined)).toEqual({ y: 100, stem: STEM });
  });
});
