import { describe, expect, it } from 'vitest';
import { currentFrame, frameSection } from './scrollStory';

describe('the scroll story', () => {
  describe('marks as current', () => {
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

  describe('gives each frame a section', () => {
    it('two screens tall by default, so a frame stays pinned for one screen of scrolling', () => {
      expect(frameSection(3).height).toBe('200svh');
    });

    it('as long as the frame asks for, counted in screens of pinned scrolling', () => {
      expect(frameSection(0, 0.6).height).toBe('160svh');
    });

    it('that stepping settles at progress 0.6, after a figure has counted up by 0.3', () => {
      expect(frameSection(3).landing).toBe('60svh');
      expect(frameSection(3, 2).landing).toBe('120svh');
    });

    it('that stepping settles on the cover at its start', () => {
      expect(frameSection(0, 0.6).landing).toBe('0svh');
    });
  });
});
