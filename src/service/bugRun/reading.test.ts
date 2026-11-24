import { describe, expect, it } from 'vitest';
import type { Tab } from '../authorising/browser';
import { aTab } from '../testing/browserDouble';
import { backFrom, boardAsked, boardHref, placeOver, type ShownBoard, type ShownPlace } from './reading';

const asked = (query: string) => boardAsked(new URLSearchParams(query));

describe('what the address of the board asked for', () => {
  it('is the first page of the whole board, given no query', () => {
    expect(asked('')).toEqual({ page: 1, search: '' });
  });

  it.each([
    ['a page', 'page=3', 3],
    ['a page written with leading zeros', 'page=007', 7],
    ['the first of a repeated page', 'page=2&page=5', 2],
  ])('is %s', (_case, query, page) => {
    expect(asked(query).page).toBe(page);
  });

  it.each([
    ['nothing', 'page='],
    ['a word', 'page=last'],
    ['zero', 'page=0'],
    ['a negative number', 'page=-2'],
    ['a fraction', 'page=2.5'],
    ['an exponent', 'page=1e3'],
    ['a hexadecimal number', 'page=0x10'],
    ['a number with spaces around it', 'page=%202%20'],
  ])('is the first page, given %s', (_case, query) => {
    expect(asked(query).page).toBe(1);
  });

  it('holds a page number far past any board to one the store can be asked for', () => {
    expect(asked(`page=${'9'.repeat(40)}`).page).toBe(1_000_000);
  });

  it.each([
    ['a part of a username', 'q=den', 'den'],
    ['one with spaces around it', 'q=%20Den%20', 'Den'],
    ['the first of a repeated search', 'q=den&q=bob', 'den'],
    ['an underscore', 'q=_', '_'],
    ['only spaces, as no search', 'q=%20%20', ''],
    ['nothing, as no search', 'q=', ''],
    ['one with a NUL byte, left out as Postgres refuses it in text', 'q=d%00en', 'den'],
    ['only a NUL byte, as no search', 'q=%00', ''],
  ])('is a search for %s', (_case, query, search) => {
    expect(asked(query).search).toBe(search);
  });

  it('cuts a search to the longest a GitLab username can be', () => {
    expect(asked(`q=${'a'.repeat(300)}`).search).toBe('a'.repeat(255));
  });
});

describe('where Back on the board goes', () => {
  const HERE = 'https://rebased.example.com';
  const A_REPORT = `${HERE}/a-viewer/2026?from=card`;

  const arriving = (tab: Tab, ...referrers: string[]): string[] =>
    referrers.map((referrer) => backFrom(tab, referrer, HERE));

  it.each([
    ['a report', A_REPORT, '/a-viewer/2026?from=card'],
    ['the start of the site', `${HERE}/`, '/'],
    ['the game', `${HERE}/bug-run`, '/bug-run'],
  ])('is %s the reader came from', (_case, referrer, back) => {
    expect(arriving(aTab(), referrer)).toEqual([back]);
  });

  it('stays where the reader came from as they turn the board’s pages and search it', () => {
    const turned = arriving(
      aTab(),
      A_REPORT,
      `${HERE}/bug-run/leaderboard`,
      `${HERE}/bug-run/leaderboard?page=2`,
      `${HERE}/bug-run/leaderboard?q=den`,
    );

    expect(turned).toEqual(Array(4).fill('/a-viewer/2026?from=card'));
  });

  it('stays where the reader came from through signing in on the board', () => {
    const signedIn = arriving(aTab(), A_REPORT, `${HERE}/authorised?code=a-code&state=a-state`);

    expect(signedIn).toEqual(['/a-viewer/2026?from=card', '/a-viewer/2026?from=card']);
  });

  it.each([
    ['another site', 'https://elsewhere.example.com/a-viewer/2026'],
    ['an address typed in, which has no referrer', ''],
    ['an address that is not one', 'not an address'],
  ])('is the start of the site for a reader who came from %s', (_case, referrer) => {
    expect(arriving(aTab(), referrer)).toEqual(['/']);
  });

  it('forgets an earlier visit once the reader comes from elsewhere', () => {
    const tab = aTab();

    expect(arriving(tab, A_REPORT, 'https://elsewhere.example.com/', `${HERE}/bug-run/leaderboard?page=2`)).toEqual([
      '/a-viewer/2026?from=card',
      '/',
      '/',
    ]);
  });

  it('is the start of the site from a page of the board the tab came to with nothing before it', () => {
    expect(arriving(aTab(), `${HERE}/bug-run/leaderboard`, `${HERE}/authorised?code=a-code`)).toEqual(['/', '/']);
  });
});

describe('the address of a page of the board', () => {
  it.each([
    ['the first page of the whole board', { page: 1, search: '' }, '/bug-run/leaderboard'],
    ['a later page', { page: 2, search: '' }, '/bug-run/leaderboard?page=2'],
    ['a search', { page: 1, search: 'den' }, '/bug-run/leaderboard?q=den'],
    ['a later page of a search', { page: 3, search: 'a b&c' }, '/bug-run/leaderboard?page=3&q=a+b%26c'],
  ])('is %s', (_case, at, href) => {
    expect(boardHref(at)).toBe(href);
  });

  it('reads back as the page it addresses', () => {
    const at = { page: 4, search: 'Den_Meister' };

    expect(boardAsked(new URL(boardHref(at), 'https://rebased.example.com').searchParams)).toEqual(at);
  });
});

describe('the line over the board telling a signed-in viewer their place', () => {
  const A_ROW = {
    rank: 1,
    subjectId: 'gid://gitlab/User/1',
    username: 'player',
    score: 10,
    archetype: null,
    yours: false,
    profile: undefined,
    report: undefined,
  };
  const PLACED: ShownPlace = { kind: 'placed', rank: 37, score: 210, at: '/bug-run/leaderboard?page=2' };
  const UNPLACED: ShownPlace = { kind: 'unplaced' };

  const aBoard = (rows: ShownBoard['rows'], search: string, place: ShownPlace | undefined): ShownBoard => ({
    kind: 'board',
    rows,
    page: 1,
    pages: 1,
    search,
    previous: undefined,
    next: undefined,
    place,
  });

  it.each([
    ['their place, over rows', aBoard([A_ROW], '', PLACED), PLACED],
    ['a lead to a round, over rows', aBoard([A_ROW], '', UNPLACED), UNPLACED],
    ['their place, over a search nobody matches', aBoard([], 'nobody', PLACED), PLACED],
    ['a lead to a round, over a search nobody matches', aBoard([], 'nobody', UNPLACED), UNPLACED],
    ['nothing for a reader signed out', aBoard([A_ROW], '', undefined), undefined],
  ])('is %s', (_case, board, line) => {
    expect(placeOver(board)).toEqual(line);
  });

  it('is nothing over an empty board, whose own line leads the viewer to a round', () => {
    expect(placeOver(aBoard([], '', UNPLACED))).toBeUndefined();
  });
});
