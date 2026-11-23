import { describe, expect, it } from 'vitest';
import { gameOf, gatheringOf, headlineOf, hudOf, loaderMark, loaderOf } from './runShown';

const UNTIL = '2026-10-23T14:00:00.000Z';

describe('what a server run is drawn as', () => {
  it.each([
    ['no run asked for', undefined, { kind: 'rest' }],
    ['a queued run, by its place', { state: 'queued', position: 3, of: 9 }, { kind: 'queued', position: 3, of: 9 }],
    ['a running one, by its sets', { state: 'running', sets: 4, of: 9 }, { kind: 'sets', done: 4, of: 9 }],
    ['one waiting on GitLab, until when', { state: 'waiting', until: UNTIL, sets: 4, of: 9 }, { kind: 'sets', done: 4, of: 9, until: UNTIL }], // biome-ignore format: one case a line
    ['a stored one, whole', { state: 'stored', at: '/a-viewer/2026', of: 9 }, { kind: 'whole', of: 9 }],
    ['a stopped one', { state: 'stopped' }, { kind: 'stopped' }],
  ] as const)('is %s', (_case, run, drawn) => {
    expect(gatheringOf(run)).toEqual(drawn);
  });
});

describe('the headline', () => {
  it.each([
    ['a queued run', { kind: 'queued', position: 3, of: 9 }, 'Your 2025 is in the queue.'],
    ['a running one', { kind: 'sets', done: 4, of: 9 }, 'Gathering your 2025.'],
    ['a stored one', { kind: 'whole', of: 9 }, 'Your 2025 is gathered.'],
  ] as const)('says where %s of the asked year stands, over what the page says at rest', (_case, gathering, said) => {
    expect(headlineOf(gathering, 2025, 'Hello, builder.')).toBe(said);
  });

  it.each([
    ['no run asked for', { kind: 'rest' }],
    ['a stopped one', { kind: 'stopped' }],
  ] as const)('says what the page says at rest for %s', (_case, gathering) => {
    expect(headlineOf(gathering, 2025, 'Hello, builder.')).toBe('Hello, builder.');
  });
});

describe('the HUD', () => {
  it.each([
    ['a queued run by its place', { kind: 'queued', position: 3, of: 9 }, 'QUEUE 03'],
    ['a running one by its record sets', { kind: 'sets', done: 4, of: 9 }, 'RECORD SETS 04 / 09'],
    ['one GitLab holds as held', { kind: 'sets', done: 4, of: 9, until: UNTIL }, 'HELD 04 / 09'],
    ['a stored one as gathered', { kind: 'whole', of: 9 }, 'GATHERED 09 / 09'],
    ['a place past 99 in full', { kind: 'queued', position: 120, of: 9 }, 'QUEUE 120'],
  ] as const)('reads %s', (_case, gathering, hud) => {
    expect(hudOf(gathering)).toBe(hud);
  });

  it.each([
    ['no run asked for', { kind: 'rest' }],
    ['a stopped one', { kind: 'stopped' }],
  ] as const)('reads nothing for %s', (_case, gathering) => {
    expect(hudOf(gathering)).toBeUndefined();
  });
});

describe('the loader over a gather', () => {
  it.each([
    [
      'a queued run by its place, with nothing gathered',
      { kind: 'queued', position: 3, of: 9 },
      {
        u: 0,
        word: 'Queued',
        said: 'Number 3 in the queue.',
        lines: [{ label: 'in the queue', value: 'number 3', done: false }],
      },
    ],
    [
      'a run early on as loading',
      { kind: 'sets', done: 2, of: 9 },
      {
        u: 2 / 9,
        word: 'Loading',
        said: '2 of 9 record sets.',
        lines: [{ label: 'record sets', value: '2 of 9', done: false }],
      },
    ],
    [
      'a run under halfway as syncing',
      { kind: 'sets', done: 4, of: 9 },
      {
        u: 4 / 9,
        word: 'Syncing',
        said: '4 of 9 record sets.',
        lines: [{ label: 'record sets', value: '4 of 9', done: false }],
      },
    ],
    [
      'a run most of the way by its share',
      { kind: 'sets', done: 7, of: 9 },
      {
        u: 7 / 9,
        word: '78%',
        said: '7 of 9 record sets.',
        lines: [{ label: 'record sets', value: '7 of 9', done: false }],
      },
    ],
    [
      'one waiting on GitLab as held, its one line the wait until when',
      { kind: 'sets', done: 4, of: 9, until: UNTIL },
      {
        u: 4 / 9,
        word: 'Held',
        said: "4 of 9 record sets. Waiting for GitLab's rate limit until 14:00.",
        lines: [{ label: 'rate limit', value: 'until 14:00', done: false }],
      },
    ],
    [
      'a whole one as ready, its log giving way to what to do next',
      { kind: 'whole', of: 9 },
      { u: 1, word: 'Ready', said: '9 of 9 record sets.', lines: [] },
    ],
  ] as const)('shows %s', (_case, gathering, shown) => {
    expect(loaderOf(gathering, 'UTC')).toEqual(shown);
  });
});

describe('the mark over the loader', () => {
  it('names the year by its last two figures', () => {
    expect(loaderMark(2026)).toBe('RB26 · FY26');
  });
});

describe('the game played over a gather', () => {
  it.each([
    ['a queued run', { kind: 'queued', position: 3, of: 9 }, { status: 'Your 2026 is in the queue.', progress: 0, done: false }], // biome-ignore format: one case a line
    ['a running one', { kind: 'sets', done: 4, of: 9 }, { status: 'Gathering your 2026.', progress: 4 / 9, done: false }], // biome-ignore format: one case a line
    ['a stored one', { kind: 'whole', of: 9 }, { status: 'Your 2026 is gathered.', progress: 1, done: true }],
  ] as const)('reads the headline, the record sets done and whether it is whole of %s', (_case, gathering, game) => {
    expect(gameOf(gathering, 2026)).toEqual(game);
  });
});
