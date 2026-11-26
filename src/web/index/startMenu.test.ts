import { describe, expect, it } from 'vitest';
import { JOURNEY_NAMES } from './runPlan';
import { cursorAfter, focusAfter, menuOf } from './startMenu';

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

describe('Other journeys on the start screen', () => {
  const journeysOf = (reader: Parameters<typeof menuOf>[0]) =>
    menuOf(reader)
      .find(({ choice }) => choice === 'journeys')
      ?.submenu?.map(({ label }) => label);

  it('follows Start, a single line whatever it opens', () => {
    expect(labels({ visitor: false, finished: false, journeys: ['collaboration'] })).toEqual([
      'Start',
      'Other journeys',
      'Dashboard',
    ]);
    expect(labels({ visitor: true, finished: false, journeys: ['sample-code', 'sample-collaboration'] })).toEqual([
      'Start',
      'Other journeys',
      'Level select',
      'Show the card',
      'Bug run',
      'Dashboard',
    ]);
  });

  it.each([
    ['the collaboration route, on the code route', ['collaboration'], ['Collaboration route']],
    ['the code route, on the collaboration route', ['code'], ['Code route']],
    [
      'the two sample years by their routes’ names, in a private year',
      ['sample-code', 'sample-collaboration'],
      [JOURNEY_NAMES.code, JOURNEY_NAMES.collaboration],
    ],
  ] as const)('opens %s', (_, journeys, opened) => {
    expect(journeysOf({ visitor: false, finished: false, journeys })).toEqual(opened);
  });

  it('opens the way back to the year and the other sample, on a sample', () => {
    const journeys = ['private', 'sample-collaboration'] as const;
    expect(journeysOf({ visitor: false, finished: false, sample: true, journeys })).toEqual([
      'Your year',
      JOURNEY_NAMES.collaboration,
    ]);
    expect(journeysOf({ visitor: true, finished: false, sample: true, journeys })).toEqual([
      'Their year',
      JOURNEY_NAMES.collaboration,
    ]);
  });

  it.each([
    ['the other route', ['collaboration'], 'Other journeys'],
    ['the sample years, in a private year', ['sample-code', 'sample-collaboration'], 'Sample years'],
    ['the way back from a sample', ['private', 'sample-collaboration'], 'Sample years'],
  ] as const)('heads %s', (_, journeys, heading) => {
    const opener = menuOf({ visitor: false, finished: false, journeys }).find(({ choice }) => choice === 'journeys');
    expect(opener).toMatchObject({ label: 'Other journeys', heading });
  });

  it('is left out where it would open nothing', () => {
    expect(labels({ visitor: false, finished: true, journeys: [] })).toEqual(
      labels({ visitor: false, finished: true }),
    );
  });

  it('follows Restart while a level waits to be continued, so a reader with a saved place still sees it', () => {
    expect(labels({ visitor: false, finished: false, left: true, journeys: ['code'] })).toEqual([
      'Continue',
      'Restart',
      'Other journeys',
      'Dashboard',
    ]);
  });

  it('is hidden while a level of the reader’s own year is paused', () => {
    expect(labels({ visitor: false, finished: true, fromLevel: true, journeys: ['collaboration'] })).toEqual([
      'Continue',
      'Restart',
      'Level select',
      'Show your card',
      'Bug run',
      'Dashboard',
    ]);
  });

  it('stays while a level of a sample is paused, the way back to the reader’s own year', () => {
    const journeys = ['private', 'sample-collaboration'] as const;
    expect(labels({ visitor: false, finished: false, fromLevel: true, sample: true, journeys })).toEqual([
      'Continue',
      'Restart',
      'Other journeys',
      'Dashboard',
    ]);
  });

  it('leaves out the card on a sample, the card shown being the sample’s and not the reader’s', () => {
    const journeys = ['private', 'sample-collaboration'] as const;
    expect(labels({ visitor: false, finished: true, sample: true, journeys })).toEqual([
      'Start',
      'Other journeys',
      'Level select',
      'Bug run',
      'Dashboard',
    ]);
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
