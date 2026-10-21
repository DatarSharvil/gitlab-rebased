import { describe, expect, it } from 'vitest';
import { currentFrame, frameFlip, frameProgress, frameSection, railBehavior, takesFlip } from './scrollStory';

describe('the scroll story', () => {
  it('alternates the halves frame by frame, the first after the cover keeping copy on the left as the mockup does', () => {
    expect([0, 1, 2, 3, 4].map(frameFlip)).toEqual([true, false, true, false, true]);
  });

  it('hands a frame its scroll progress, held between 0 and 1 when the scroll overshoots', () => {
    expect([-0.2, 0, 0.42, 1, 1.3].map((raw) => frameProgress(raw, false))).toEqual([0, 0, 0.42, 1, 1]);
  });

  it('shows every frame finished under reduced motion, wherever the page is scrolled', () => {
    expect([0, 0.42, 1].map((raw) => frameProgress(raw, true))).toEqual([1, 1, 1]);
  });

  describe('marks as current', () => {
    // Sections of 200svh in a 900px viewport start every 1800px.
    const starts = [0, 1800, 3600];

    it('the frame on screen while its stage is pinned', () => {
      expect(currentFrame(0, 900, starts)).toBe(0);
      expect(currentFrame(1800 + 450, 900, starts)).toBe(1);
      expect(currentFrame(3600 + 900, 900, starts)).toBe(2);
    });

    it('the next frame once it fills more than half the screen, as the mockup switches', () => {
      expect(currentFrame(1800 - 451, 900, starts)).toBe(0);
      expect(currentFrame(1800 - 450, 900, starts)).toBe(1);
    });

    it('the first frame before the story has been measured', () => {
      expect(currentFrame(0, 900, [])).toBe(0);
    });
  });

  it('glides to a frame from the rail, and jumps there under reduced motion', () => {
    expect(railBehavior(false)).toBe('smooth');
    expect(railBehavior(true)).toBe('auto');
  });

  describe('gives each frame a section', () => {
    it('two screens tall by default, so a frame stays pinned for one screen of scrolling', () => {
      expect(frameSection(3).height).toBe('200svh');
    });

    it('as long as the frame asks for, counted in screens of pinned scrolling', () => {
      expect(frameSection(0, 0.6).height).toBe('160svh');
    });

    it('that a rail dot lands at progress 0.6, after a figure has counted up by 0.3', () => {
      expect(frameSection(3).landing).toBe('60svh');
      expect(frameSection(3, 2).landing).toBe('120svh');
    });

    it('that the cover’s dot lands at its start', () => {
      expect(frameSection(0, 0.6).landing).toBe('0svh');
    });
  });

  it('hands flip only to a frame that declares it, so the cover and closing get no stray attribute', () => {
    expect(takesFlip({ props: { flip: { type: Boolean } } })).toBe(true);
    expect(takesFlip({ props: ['progress', 'flip'] })).toBe(true);
    expect(takesFlip({ props: { progress: { type: Number } } })).toBe(false);
    expect(takesFlip({})).toBe(false);
  });
});
