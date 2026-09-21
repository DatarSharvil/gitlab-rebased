import { describe, expect, it } from 'vitest';
import type { PublishedData } from '~/cli/published_data';
import { CORPUS_YEAR, publishedCorpus } from '~/cli/published_data_double';
import { usernameKey } from '~/shared/usernames';
import { AUTHORISATION } from '../authorising/browser';
import type { Provenance, ReportStore, StoredReport } from '../serving/store';
import { accountIn } from '../serving/viewing';
import { anInstance, LIFETIME_SECONDS, THE_INSTANCE } from '../testing/authorisationDouble';
import { type Answering, answerFor, askedFor } from './answering';

const PAGES = ['', 'overview', 'stats', 'social', 'code', 'impact'];

const SUBJECT = publishedCorpus.user_info.username;
const YEAR = String(CORPUS_YEAR);
const A_FINISHED_YEAR = String(CORPUS_YEAR - 1);

/** The clock the licence is decided against: `CORPUS_YEAR` is the year still being gathered. */
const NOW = new Date(`${CORPUS_YEAR}-06-01T00:00:00Z`);

const GATHERED: Provenance = {
  instanceUrl: THE_INSTANCE.instanceUrl,
  gatheredAt: '2027-01-01T00:00:00.000Z',
  tokenOwner: 'subject',
};

/** The account the corpus is about, as the instance it was gathered from would answer for it. */
const THE_SUBJECT_ACCOUNT = accountIn(publishedCorpus.user_info.id) ?? 0;

/** The account `authorisationDouble` has the instance answer for, so a report of it is somebody's own. */
const THE_VIEWER_ACCOUNT = 42;

const reportOf = (username: string, account: number): PublishedData => ({
  ...publishedCorpus,
  user_info: { ...publishedCorpus.user_info, id: `gid://gitlab/User/${account}`, username },
});

const row = (username: string, year: string, account = THE_SUBJECT_ACCOUNT): StoredReport => ({
  subjectId: `gid://gitlab/User/${account}`,
  username,
  year,
  provenance: GATHERED,
  report: reportOf(username, account),
});

/** The store's index is keyed on a folded spelling, so `find` here folds one too. */
const holding = (...rows: StoredReport[]): ReportStore => ({
  find: async (subject, year) =>
    rows.find((held) => usernameKey(held.username) === usernameKey(subject) && held.year === year),
  yearsFor: async (subject) =>
    rows
      .filter((held) => usernameKey(held.username) === usernameKey(subject))
      .map(({ year }) => year)
      .sort()
      .reverse(),
  save: async () => undefined,
  list: async () => [],
  close: async () => undefined,
});

/** Nobody is signed in, and no instance is there to ask: the reading every stranger gets. */
const asAnyone = (store: ReportStore): Answering => ({ store, offering: () => undefined, now: NOW });

/** Signed in as the account the report is about, which is the one reading served whole. */
const asTheSubject = (store: ReportStore): Answering => ({
  store,
  offering: () => THE_INSTANCE,
  send: anInstance().send,
  now: NOW,
});

const asking = (path: string): Request =>
  new Request(`https://rebased.example.com${path}`, {
    headers: {
      cookie: `${AUTHORISATION}=${encodeURIComponent(
        JSON.stringify({ accessToken: 'an-access-token', expiresAt: NOW.getTime() + LIFETIME_SECONDS * 1000 }),
      )}`,
    },
  });

const answering = (path: string, rest: string | undefined, deps: Answering) => {
  const [, subject] = path.split('/');

  return answerFor(asking(path), subject ?? '', rest, deps);
};

describe('what the rest of an address asked for', () => {
  it.each([
    ['a year alone, which is the story of it', '2025', { year: '2025', page: '' }],
    ['a year and a page of it', '2025/overview', { year: '2025', page: 'overview' }],
    ['a year with nothing after the separator', '2025/', { year: '2025', page: '' }],
    ['a page with nothing after it', '2025/overview/', { year: '2025', page: 'overview' }],
  ])('is %s', (_case, rest, expected) => {
    expect(askedFor(rest, PAGES)).toEqual(expected);
  });

  it.each([
    ['a link carrying only the person', undefined],
    ['something that is not a year', 'last'],
    ['one two digits short of a year', '25'],
    ['a page of no year', 'overview'],
    ['a page this site does not have', '2025/bio'],
    ['more path than a page of a year', '2025/overview/2024'],
  ])('is no year and no page, given %s', (_case, rest) => {
    expect(askedFor(rest, PAGES)).toEqual({ page: '' });
  });

  it('reads the pages off the site, so a route hands over a path and nothing else', () => {
    expect(askedFor('2025/impact')).toEqual({ year: '2025', page: 'impact' });
  });
});

describe('what the service answers at a subject’s address', () => {
  it('sends an address carrying only the person to the newest year held of them', async () => {
    const store = holding(row(SUBJECT, A_FINISHED_YEAR), row(SUBJECT, YEAR));

    expect(await answering(`/${SUBJECT}`, undefined, asAnyone(store))).toEqual({
      kind: 'elsewhere',
      at: `/${SUBJECT}/${YEAR}`,
    });
  });

  it('holds nothing for a person no report is about, rather than answering with somebody else’s', async () => {
    const answer = await answering(`/${SUBJECT}`, undefined, asAnyone(holding()));

    expect(answer.kind).toBe('nothing');
    expect(answer.kind === 'nothing' && answer.years).toEqual([]);
    expect(answer.kind === 'nothing' && answer.year).toBeUndefined();
  });

  it.each([
    ['something that is not a year', 'last'],
    ['one two digits short of a year', '25'],
    ['more path than a page of a year', '2024/and-more'],
  ])('names no year given %s, even where years are held', async (_case, rest) => {
    const answer = await answering(`/${SUBJECT}/${rest}`, rest, asAnyone(holding(row(SUBJECT, YEAR))));

    expect(answer.kind).toBe('nothing');
    expect(answer.kind === 'nothing' && answer.year).toBeUndefined();
    expect(answer.kind === 'nothing' && answer.years).toEqual([YEAR]);
  });

  it('offers the years it does hold at an address no report of theirs is at', async () => {
    const store = holding(row(SUBJECT, A_FINISHED_YEAR), row(SUBJECT, YEAR));
    const answer = await answering(`/${SUBJECT}/2019`, '2019', asAnyone(store));

    expect(answer.kind).toBe('nothing');
    expect(answer.kind === 'nothing' && answer.year).toBe('2019');
    expect(answer.kind === 'nothing' && answer.years).toEqual([YEAR, A_FINISHED_YEAR]);
  });

  it('answers with the page at the one address that page has', async () => {
    const answer = await answering(`/${SUBJECT}/${YEAR}/code`, `${YEAR}/code`, asAnyone(holding(row(SUBJECT, YEAR))));

    expect(answer.kind).toBe('page');
    expect(answer.kind === 'page' && answer.page).toBe('code');
    expect(answer.kind === 'page' && answer.base).toBe(`/${SUBJECT}/${YEAR}`);
  });

  it.each([
    ['a username spelled another way', `/${SUBJECT.toUpperCase()}/${YEAR}/code`, `${YEAR}/code`],
    ['a path ending in a separator', `/${SUBJECT}/${YEAR}/code/`, `${YEAR}/code/`],
  ])('sends %s to the one address that page has', async (_case, path, rest) => {
    expect(await answering(path, rest, asAnyone(holding(row(SUBJECT, YEAR))))).toEqual({
      kind: 'elsewhere',
      at: `/${SUBJECT}/${YEAR}/code`,
    });
  });

  it('sends a reader to the year the store answered with, rather than the year they asked for', async () => {
    const store: ReportStore = { ...holding(row(SUBJECT, YEAR)), find: async () => row(SUBJECT, YEAR) };

    expect(await answering(`/${SUBJECT}/2019`, '2019', asAnyone(store))).toEqual({
      kind: 'elsewhere',
      at: `/${SUBJECT}/${YEAR}`,
    });
  });
});

describe('what a cache may do with what the service answered', () => {
  const directives = (answer: Awaited<ReturnType<typeof answerFor>>): string[] => {
    if (answer.kind === 'elsewhere') throw new Error('a redirect carries no headers of its own');
    return (answer.headers.get('cache-control') ?? '').split(',').map((directive) => directive.trim());
  };

  it('keeps no part of a subject’s own reading, and says the reading came with a cookie', async () => {
    const store = holding(row(SUBJECT, YEAR, THE_VIEWER_ACCOUNT));
    const answer = await answering(`/${SUBJECT}/${YEAR}`, YEAR, asTheSubject(store));

    expect(answer.kind === 'page' && answer.served.report.run_capabilities.privateWork).toBe(true);
    expect(directives(answer)).toEqual(['private', 'no-store']);
    expect(answer.kind !== 'elsewhere' && answer.headers.get('vary')).toBe('cookie');
  });

  it('lets a shared cache keep a stranger’s reading of the same address', async () => {
    const answer = await answering(`/${SUBJECT}/${YEAR}`, YEAR, asAnyone(holding(row(SUBJECT, YEAR))));

    expect(answer.kind === 'page' && answer.served.report.run_capabilities.privateWork).toBe(false);
    expect(directives(answer)).toContain('public');
    expect(answer.kind !== 'elsewhere' && answer.headers.get('vary')).toBe('cookie');
  });

  it('keeps a finished year forever, that year being over rather than merely gathered', async () => {
    const store = holding(row(SUBJECT, A_FINISHED_YEAR));
    const answer = await answering(`/${SUBJECT}/${A_FINISHED_YEAR}`, A_FINISHED_YEAR, asAnyone(store));

    expect(directives(answer)).toContain('s-maxage=31536000');
    expect(directives(answer)).toContain('max-age=0');
  });

  it('keeps the year still being gathered only briefly, the next run being what it waits for', async () => {
    const answer = await answering(`/${SUBJECT}/${YEAR}`, YEAR, asAnyone(holding(row(SUBJECT, YEAR))));

    expect(directives(answer)).toContain('s-maxage=3600');
  });

  it('keeps a miss no longer than the year that is still going', async () => {
    const answer = await answering(`/${SUBJECT}/2019`, '2019', asAnyone(holding(row(SUBJECT, YEAR))));

    expect(directives(answer)).toContain('s-maxage=3600');
    expect(answer.kind !== 'elsewhere' && answer.headers.get('vary')).toBe('cookie');
  });

  it('carries no headers on a redirect, the address named coming from the store and not the reader', async () => {
    const answer = await answering(`/${SUBJECT}`, undefined, asAnyone(holding(row(SUBJECT, YEAR))));

    expect(answer).toEqual({ kind: 'elsewhere', at: `/${SUBJECT}/${YEAR}` });
    expect('headers' in answer).toBe(false);
  });
});
