import { describe, expect, it } from 'vitest';
import { announcement, haltsGlide, type Press, stepFor, tickFor } from './storySteps';

const press = (key: string, more: Partial<Press> = {}): Press => ({ key, modified: false, target: 'BODY', ...more });

describe('stepping through the story', () => {
  describe('steps one frame', () => {
    it('forward on → or j, and back on ← or k', () => {
      expect(stepFor(press('ArrowRight'), 4, 11)).toBe(5);
      expect(stepFor(press('j'), 4, 11)).toBe(5);
      expect(stepFor(press('ArrowLeft'), 4, 11)).toBe(3);
      expect(stepFor(press('k'), 4, 11)).toBe(3);
    });

    it('with Shift held or Caps Lock on', () => {
      expect(stepFor(press('J'), 4, 11)).toBe(5);
      expect(stepFor(press('K'), 4, 11)).toBe(3);
    });

    it('no further than the cover or the last frame', () => {
      expect(stepFor(press('ArrowLeft'), 0, 11)).toBe(0);
      expect(stepFor(press('ArrowRight'), 10, 11)).toBe(10);
    });
  });

  describe('begins on Enter', () => {
    it('from the cover, whether nothing or its heading has focus', () => {
      expect(stepFor(press('Enter'), 0, 11)).toBe(1);
      expect(stepFor(press('Enter', { target: 'H1' }), 0, 11)).toBe(1);
    });

    it('nowhere past the cover', () => {
      expect(stepFor(press('Enter'), 3, 11)).toBeUndefined();
    });

    it.each(['A', 'BUTTON'])('never in place of an %s that Enter presses', (target) => {
      expect(stepFor(press('Enter', { target }), 0, 11)).toBeUndefined();
    });
  });

  describe('leaves the key to the browser', () => {
    it.each(['INPUT', 'TEXTAREA', 'SELECT'])('while focus is in an %s', (target) => {
      expect(stepFor(press('ArrowRight', { target }), 4, 11)).toBeUndefined();
      expect(stepFor(press('j', { target }), 4, 11)).toBeUndefined();
    });

    it('while focus is in editable content, such as a contenteditable region', () => {
      expect(stepFor(press('ArrowRight', { target: 'DIV', editable: true }), 4, 11)).toBeUndefined();
      expect(stepFor(press('k', { target: 'DIV', editable: true }), 4, 11)).toBeUndefined();
      expect(stepFor(press('Enter', { target: 'DIV', editable: true }), 0, 11)).toBeUndefined();
    });

    it('with a modifier held, so the browser’s own shortcuts work', () => {
      expect(stepFor(press('ArrowLeft', { modified: true }), 4, 11)).toBeUndefined();
    });

    it.each([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End'])(
      'to scroll on %j, which halts a glide under way',
      (key) => {
        expect(stepFor(press(key), 4, 11)).toBeUndefined();
        expect(haltsGlide(key)).toBe(true);
      },
    );

    it('and lets a glide run on a key that does not scroll', () => {
      expect(haltsGlide('Tab')).toBe(false);
      expect(haltsGlide('ArrowRight')).toBe(false);
    });
  });

  describe('moves focus along the tick bar', () => {
    it('one tick on an arrow, and to either end on Home or End', () => {
      expect(tickFor('ArrowRight', 4, 11)).toBe(5);
      expect(tickFor('ArrowDown', 4, 11)).toBe(5);
      expect(tickFor('ArrowLeft', 4, 11)).toBe(3);
      expect(tickFor('ArrowUp', 4, 11)).toBe(3);
      expect(tickFor('Home', 4, 11)).toBe(0);
      expect(tickFor('End', 4, 11)).toBe(10);
    });

    it('no further than the first or last tick, and not at all on another key', () => {
      expect(tickFor('ArrowLeft', 0, 11)).toBe(0);
      expect(tickFor('ArrowRight', 10, 11)).toBe(10);
      expect(tickFor('Enter', 4, 11)).toBeUndefined();
    });
  });

  describe('announces the frame stepped to', () => {
    it('as a part of however many frames there are, with its label and headline', () => {
      expect(announcement(2, 11, 'Multiply', 'Then it multiplied.')).toBe(
        'Part 3 of 11: Multiply. Then it multiplied.',
      );
    });

    it('by its label alone when it has no headline, collapsing the heading’s whitespace when it has one', () => {
      expect(announcement(1, 11, 'Blank page', '')).toBe('Part 2 of 11: Blank page');
      expect(announcement(0, 11, 'Cover', '\n  GitLab\n  Rebased  2026 ')).toBe(
        'Part 1 of 11: Cover. GitLab Rebased 2026',
      );
    });
  });
});
