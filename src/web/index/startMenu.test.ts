import { describe, expect, it } from 'vitest';
import { acrossAfter, cursorAfter, focusAfter, lineUnder, menuOf } from './startMenu';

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
      'Bug run',
      'Dashboard',
    ]);
  });

  it('offers a visitor every option at once, the card being someone else’s', () => {
    expect(labels({ visitor: true, finished: false })).toEqual([
      'Start',
      'Level select',
      'Show the card',
      'Bug run',
      'Dashboard',
    ]);
  });
});

describe('Bug run on the start screen', () => {
  const bugRun = (reader: Parameters<typeof menuOf>[0]) => menuOf(reader).find(({ choice }) => choice === 'bugRun');

  it('opens Start and the leaderboard where there is a board', () => {
    expect(bugRun({ visitor: true, finished: false, board: true })?.submenu?.map(({ label }) => label)).toEqual([
      'Start',
      'Leaderboard',
    ]);
  });

  it('starts the game straight away without a board', () => {
    expect(bugRun({ visitor: true, finished: false })?.submenu).toBeUndefined();
    expect(bugRun({ visitor: false, finished: true, board: false })?.submenu).toBeUndefined();
  });

  it('shows where Level select shows, a board or not', () => {
    expect(labels({ visitor: false, finished: false, board: true })).toEqual(['Start', 'Dashboard']);
    expect(labels({ visitor: false, finished: true, board: true })).toEqual(labels({ visitor: false, finished: true }));
  });
});

describe('the start screen for an owner who left a level midway', () => {
  it('leads with Continue and Restart, the rest waiting until they have reached the card', () => {
    expect(labels({ visitor: false, finished: false, left: true })).toEqual(['Continue', 'Restart', 'Dashboard']);
  });

  it('offers every option once they have reached the card', () => {
    expect(labels({ visitor: false, finished: true, left: true })).toEqual([
      'Continue',
      'Restart',
      'Level select',
      'Show your card',
      'Bug run',
      'Dashboard',
    ]);
  });

  it('offers a visitor no Continue', () => {
    expect(labels({ visitor: true, finished: false, left: true })).toEqual(labels({ visitor: true, finished: false }));
  });
});

describe('the menu inside a level', () => {
  it('leads with Continue and Restart, and keeps the dashboard for an owner who has not reached the card', () => {
    expect(labels({ visitor: false, finished: false, fromLevel: true })).toEqual(['Continue', 'Restart', 'Dashboard']);
  });

  it('offers the rest once the owner has reached the card, or to a visitor', () => {
    const everything = ['Continue', 'Restart', 'Level select', 'Show your card', 'Bug run', 'Dashboard'];
    expect(labels({ visitor: false, finished: true, fromLevel: true })).toEqual(everything);
    expect(labels({ visitor: true, finished: false, fromLevel: true })).toEqual(everything.with(3, 'Show the card'));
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

describe('the cursor across the columns of level select', () => {
  const press = (key: string, held: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey', boolean>> = {}) => ({
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...held,
  });

  it('moves to the same row of the other column', () => {
    expect([acrossAfter(press('ArrowRight'), 2, 14, 7), acrossAfter(press('ArrowLeft'), 9, 14, 7)]).toEqual([9, 2]);
  });

  it('lands on the last level from a row the right column is too short for', () => {
    expect(acrossAfter(press('ArrowRight'), 6, 12, 7)).toBe(11);
  });

  it('leaves the key to the browser at the outer edge of either column', () => {
    expect([acrossAfter(press('ArrowLeft'), 3, 14, 7), acrossAfter(press('ArrowRight'), 10, 14, 7)]).toEqual([
      undefined,
      undefined,
    ]);
  });

  it('leaves the key to the browser in a single column', () => {
    expect([acrossAfter(press('ArrowRight'), 2, 14, 14), acrossAfter(press('ArrowLeft'), 2, 5, 7)]).toEqual([
      undefined,
      undefined,
    ]);
  });

  it.each(['ctrlKey', 'metaKey', 'altKey'] as const)('leaves a key held with %s to the browser', (modifier) => {
    const held = { [modifier]: true };
    expect([acrossAfter(press('ArrowRight', held), 2, 14, 7), acrossAfter(press('ArrowLeft', held), 9, 14, 7)]).toEqual(
      [undefined, undefined],
    );
  });

  it('leaves every other key to the menu cursor', () => {
    expect([acrossAfter(press('ArrowDown'), 2, 14, 7), acrossAfter(press('Enter'), 2, 14, 7)]).toEqual([
      undefined,
      undefined,
    ]);
  });
});

describe('the line under level select', () => {
  const levels = [{ about: 'your year on GitLab, in levels' }, { about: 'the first change you merged' }];

  it('says what the highlighted level is about, Back being the first row', () => {
    expect([lineUnder(levels, 1), lineUnder(levels, 2)]).toEqual([
      'your year on GitLab, in levels',
      'the first change you merged',
    ]);
  });

  it('is empty while Back is highlighted', () => {
    expect(lineUnder(levels, 0)).toBe('');
  });
});

describe('the focus when the menu changes under it', () => {
  const owner = menuOf({ visitor: false, finished: false });
  const finished = menuOf({ visitor: false, finished: true });
  const leftMidway = menuOf({ visitor: false, finished: false, left: true });
  const visitor = menuOf({ visitor: true, finished: false, left: true });

  it('follows the focused option to its new place', () => {
    expect(focusAfter(owner, finished, 1)).toBe(finished.findIndex(({ choice }) => choice === 'dashboard'));
  });

  it('stays at the same place for an option that went, the last one at most', () => {
    expect(focusAfter(finished, owner, 2)).toBe(1);
    expect(focusAfter(finished, owner, 3)).toBe(1);
  });

  it('lands on Start when Continue goes because the reader turns out to be a visitor', () => {
    expect(focusAfter(leftMidway, visitor, 0)).toBe(0);
  });
});
