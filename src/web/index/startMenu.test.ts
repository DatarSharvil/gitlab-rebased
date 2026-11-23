import { describe, expect, it } from 'vitest';
import { cursorAfter, menuOf } from './startMenu';

const labels = (reader: Parameters<typeof menuOf>[0]) => menuOf(reader).map(({ label }) => label);

describe('the start screen menu', () => {
  it('offers an owner only Start and the dashboard until they have reached the card', () => {
    expect(labels({ visitor: false, finished: false })).toEqual(['Start', 'Dashboard']);
  });

  it('offers an owner who finished once every option', () => {
    expect(labels({ visitor: false, finished: true })).toEqual([
      'Start',
      'Level select',
      'Show your card',
      'Dashboard',
    ]);
  });

  it('offers a visitor every option at once, the card being someone else’s', () => {
    expect(labels({ visitor: true, finished: false })).toEqual(['Start', 'Level select', 'Show the card', 'Dashboard']);
  });
});

describe('the menu cursor', () => {
  it('moves down and up, and wraps around at either end', () => {
    expect([cursorAfter('ArrowDown', 0, 4), cursorAfter('ArrowDown', 3, 4)]).toEqual([1, 0]);
    expect([cursorAfter('ArrowUp', 2, 4), cursorAfter('ArrowUp', 0, 4)]).toEqual([1, 3]);
  });

  it('jumps to the first and the last option', () => {
    expect([cursorAfter('Home', 2, 4), cursorAfter('End', 1, 4)]).toEqual([0, 3]);
  });

  it('stays put for any other key', () => {
    expect([cursorAfter('ArrowLeft', 2, 4), cursorAfter('Enter', 2, 4)]).toEqual([undefined, undefined]);
  });
});
