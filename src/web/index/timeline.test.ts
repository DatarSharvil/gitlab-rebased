import { describe, expect, it } from 'vitest';
import { frameSection, pinnedStage, stagePhases, timelineAt } from './timeline';

const VIEWPORT = 1000;
const SECTIONS = [
  { start: 0, end: 600 },
  { start: 1600, end: 2600 },
  { start: 3600, end: 4050 },
];

const at = (scroll: number, reduced = false) => timelineAt(scroll, SECTIONS, VIEWPORT, reduced);

describe('the story timeline', () => {
  describe('puts on the stage', () => {
    it('the next frame 1.1 screens before its section pins, while the last one is still leaving', () => {
      expect(at(499).stage).toEqual({ frame: 0, progress: expect.closeTo(499 / 600) });
      expect(at(500).stage).toEqual({ frame: 1, progress: 0 });
      expect(at(1600).stage).toEqual({ frame: 1, progress: expect.closeTo(1100 / 2100) });
    });

    it('the last frame settled past its end, and the first before it starts', () => {
      expect(at(9000).stage).toEqual({ frame: 2, progress: 1 });
      expect(at(-50).stage).toEqual({ frame: 0, progress: 0 });
    });
  });

  describe('marks as current in the tick bar', () => {
    it('the frame on screen while its section is pinned', () => {
      expect(at(0).current).toBe(0);
      expect(at(2100).current).toBe(1);
      expect(at(4600).current).toBe(2);
    });

    it('the next frame once it fills more than half the screen, as the mockup switches', () => {
      expect(at(1099).current).toBe(0);
      expect(at(1100).current).toBe(1);
    });
  });

  it('stands at the start of the first frame before the story has been measured', () => {
    expect(timelineAt(0, [], VIEWPORT, false)).toEqual({
      current: 0,
      page: 0,
      stage: { frame: 0, progress: 0 },
      sections: [],
    });
  });

  it('runs each section from 0 as it pins to 1 as it unpins, or shows it finished under reduced motion', () => {
    expect(at(2100).sections).toEqual([1, 0.5, 0]);
    expect(at(2100, true).sections).toEqual([1, 1, 1]);
  });

  it('runs the page from the first section pinning to the last unpinning', () => {
    expect(at(2025).page).toBe(0.5);
    expect(at(9000).page).toBe(1);
  });

  describe('gives each frame a section', () => {
    it('a screen taller than the frame’s length, two screens by default', () => {
      expect(frameSection(3).height).toBe('200svh');
      expect(frameSection(0, 0.6).height).toBe('160svh');
    });

    it('that stepping settles at progress 0.6, and on the cover at its start', () => {
      expect(frameSection(3).landing).toBe('60svh');
      expect(frameSection(3, 2).landing).toBe('120svh');
      expect(frameSection(0, 0.6).landing).toBe('0svh');
    });
  });

  describe('reads a frame pinned on its own, as Storybook and a frame’s copy do', () => {
    it('at the stage progress the page gives its section, whatever the section’s length', () => {
      expect(pinnedStage(0.5)).toBeCloseTo(at(2100).stage.progress);
      expect(pinnedStage(0.6, 0.45)).toBeCloseTo(at(3870).stage.progress);
    });

    it('at the landing stepping settles on, for a frame of any length', () => {
      const page = (lengths: readonly number[]) => {
        let top = 0;
        return lengths.map((length) => {
          const section = { start: top, end: top + length * VIEWPORT };
          top += (1 + length) * VIEWPORT;
          return section;
        });
      };
      const lengths = [0.6, 1, 1.6, 1];
      const sections = page(lengths);
      const landed = sections.map(({ start }, index) =>
        timelineAt(start + (index ? 0.6 * (lengths[index] ?? 1) * VIEWPORT : 0), sections, VIEWPORT, false),
      );
      expect(landed.map(({ stage }) => stage)).toEqual([
        { frame: 0, progress: 0 },
        { frame: 1, progress: expect.closeTo(pinnedStage(0.6)) },
        { frame: 2, progress: expect.closeTo(pinnedStage(0.6, 1.6)) },
        { frame: 3, progress: expect.closeTo(pinnedStage(0.6)) },
      ]);
    });

    it('splitting it into the lead block’s hop, the cells’ arrival and the frame’s own action', () => {
      expect(stagePhases(pinnedStage(0))).toEqual({
        hop: 1,
        arrive: expect.closeTo(0.361, 3),
        action: expect.closeTo(0.1996, 4),
      });
      expect(stagePhases(pinnedStage(1))).toEqual({ hop: 1, arrive: 1, action: 1 });
    });
  });
});
