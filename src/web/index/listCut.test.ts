import { describe, expect, it } from 'vitest';
import { bandHeight, shownLines } from './listCut';

const line = (row: number, left = 64, right = 240) => ({ left, right, top: 386 + row * 20, bottom: 406 + row * 20 });
const runner = { left: 488, right: 588, top: 364, bottom: 438 };
const collectible = { left: 96, right: 160, top: 460, bottom: 520 };

describe('the lines a caption’s list shows', () => {
  it('shows every line when none comes near what the runner needs clear', () => {
    expect(shownLines([line(0), line(1), line(2)], [runner])).toBe(3);
  });

  it('ends the list above the first line that would cover the collectible, and shows none after it', () => {
    expect(shownLines([line(0), line(1), line(2), line(3), line(0, 330, 420)], [collectible])).toBe(3);
  });

  it('keeps a line off what it would only graze, so its plate never touches the runner', () => {
    expect(shownLines([line(0, 64, 485)], [runner])).toBe(0);
  });

  it('lets a list the screen does not lay out cover nothing', () => {
    const unlaid = { left: 0, right: 0, top: 0, bottom: 0 };
    expect(shownLines([unlaid, unlaid], [{ left: -40, right: 40, top: -20, bottom: 20 }])).toBe(2);
  });

  it('shows no line when the first already sits in the runner’s way', () => {
    expect(shownLines([line(0, 400, 520), line(1)], [runner])).toBe(0);
  });
});

describe('the band behind a caption', () => {
  const caption = { left: 50, right: 613, top: 96, bottom: 420 };

  it('wraps the whole caption when nothing the runner needs is under it', () => {
    expect(bandHeight(caption, [{ left: 700, right: 800, top: 300, bottom: 380 }])).toBeUndefined();
  });

  it('ends a margin above the runner when the caption would reach it', () => {
    expect(bandHeight(caption, [runner])).toBe(364 - 8 - 96);
  });

  it('ends above the highest of what it would reach', () => {
    const toast = { left: 480, right: 596, top: 322, bottom: 346 };
    expect(bandHeight(caption, [runner, toast])).toBe(322 - 8 - 96);
  });

  it('ignores what sits below the caption and its margin', () => {
    expect(bandHeight(caption, [{ ...runner, top: 430, bottom: 500 }])).toBeUndefined();
  });

  it('draws no band when the runner is already level with its top', () => {
    expect(bandHeight(caption, [{ ...runner, top: 90, bottom: 160 }])).toBe(0);
  });
});
