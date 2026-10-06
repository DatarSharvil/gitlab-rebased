import { describe, expect, it } from 'vitest';
import type { PublishedData } from '~/cli/published_data';
import { CORPUS_YEAR, publicCorpus } from '~/cli/published_data_double';
import type { Provenance, Store, StoredReport } from '../serving/store';
import { accountIn } from '../serving/viewing';
import { THE_INSTANCE } from '../testing/authorisationDouble';
import { aStore } from '../testing/memoryStore';
import { type Answering, answerFor, askedFor } from './answering';

const PAGES = ['', 'overview', 'stats', 'social', 'code', 'impact'];

const SUBJECT = publicCorpus.user_info.username;
const YEAR = String(CORPUS_YEAR);
const A_FINISHED_YEAR = String(CORPUS_YEAR - 1);

const NOW = new Date(`${CORPUS_YEAR}-06-01T00:00:00Z`);

const GATHERED: Provenance = {
  instanceUrl: THE_INSTANCE.instanceUrl,
  gatheredAt: '2027-01-01T00:00:00.000Z',
};

const THE_SUBJECT_ACCOUNT = accountIn(publicCorpus.user_info.id) ?? 0;

const reportOf = (username: string): PublishedData => ({
  ...publicCorpus,
  user_info: { ...publicCorpus.user_info, id: `gid://gitlab/User/${THE_SUBJECT_ACCOUNT}`, username },
});

const row = (username: string, year: string): StoredReport => ({
  subjectId: `gid://gitlab/User/${THE_SUBJECT_ACCOUNT}`,
  username,
  year,
  provenance: GATHERED,
  report: reportOf(username),
});

const asAnyone = (store: Store): Answering => ({ store, now: NOW });

const answering = (path: string, rest: string | undefined, deps: Answering) => {
  const [, subject] = path.split('/');

  return answerFor(new URL(`https://rebased.example.com${path}`), subject ?? '', rest, deps);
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
});

describe('what the service answers at a subject’s address', () => {
  it('sends an address carrying only the person to the newest year held of them', async () => {
    const store = aStore(row(SUBJECT, A_FINISHED_YEAR), row(SUBJECT, YEAR));

    expect(await answering(`/${SUBJECT}`, undefined, asAnyone(store))).toEqual({
      kind: 'elsewhere',
      at: `/${SUBJECT}/${YEAR}`,
    });
  });

  it('holds nothing for a person no report is about, rather than answering with somebody else’s', async () => {
    const answer = await answering(`/${SUBJECT}`, undefined, asAnyone(aStore()));

    expect(answer.kind).toBe('nothing');
    expect(answer.kind === 'nothing' && answer.years).toEqual([]);
    expect(answer.kind === 'nothing' && answer.year).toBeUndefined();
  });

  it.each([
    ['something that is not a year', 'last'],
    ['one two digits short of a year', '25'],
    ['more path than a page of a year', '2024/and-more'],
  ])('names no year given %s, even where years are held', async (_case, rest) => {
    const answer = await answering(`/${SUBJECT}/${rest}`, rest, asAnyone(aStore(row(SUBJECT, YEAR))));

    expect(answer.kind).toBe('nothing');
    expect(answer.kind === 'nothing' && answer.year).toBeUndefined();
    expect(answer.kind === 'nothing' && answer.years).toEqual([YEAR]);
  });

  it('offers the years it does hold at an address no report of theirs is at', async () => {
    const store = aStore(row(SUBJECT, A_FINISHED_YEAR), row(SUBJECT, YEAR));
    const answer = await answering(`/${SUBJECT}/2019`, '2019', asAnyone(store));

    expect(answer.kind).toBe('nothing');
    expect(answer.kind === 'nothing' && answer.year).toBe('2019');
    expect(answer.kind === 'nothing' && answer.years).toEqual([YEAR, A_FINISHED_YEAR]);
  });

  it('answers with the page at the one address that page has', async () => {
    const answer = await answering(`/${SUBJECT}/${YEAR}/code`, `${YEAR}/code`, asAnyone(aStore(row(SUBJECT, YEAR))));

    expect(answer.kind).toBe('page');
    expect(answer.kind === 'page' && answer.page).toBe('code');
    expect(answer.kind === 'page' && answer.base).toBe(`/${SUBJECT}/${YEAR}`);
  });

  it.each([
    ['a username spelled another way', `/${SUBJECT.toUpperCase()}/${YEAR}/code`, `${YEAR}/code`],
    ['a path ending in a separator', `/${SUBJECT}/${YEAR}/code/`, `${YEAR}/code/`],
  ])('sends %s to the one address that page has', async (_case, path, rest) => {
    expect(await answering(path, rest, asAnyone(aStore(row(SUBJECT, YEAR))))).toEqual({
      kind: 'elsewhere',
      at: `/${SUBJECT}/${YEAR}/code`,
    });
  });

  it('sends a reader to the year the store answered with, rather than the year they asked for', async () => {
    const store: Store = { ...aStore(row(SUBJECT, YEAR)), find: async () => row(SUBJECT, YEAR) };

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

  it('lets a shared cache keep the page at an address', async () => {
    const answer = await answering(`/${SUBJECT}/${YEAR}`, YEAR, asAnyone(aStore(row(SUBJECT, YEAR))));

    expect(directives(answer)).toContain('public');
    expect(answer.kind !== 'elsewhere' && answer.headers.get('vary')).toBe('cookie');
  });

  it('keeps a finished year forever, that year being over rather than merely gathered', async () => {
    const store = aStore(row(SUBJECT, A_FINISHED_YEAR));
    const answer = await answering(`/${SUBJECT}/${A_FINISHED_YEAR}`, A_FINISHED_YEAR, asAnyone(store));

    expect(directives(answer)).toContain('s-maxage=31536000');
    expect(directives(answer)).toContain('max-age=0');
  });

  it('keeps the year still being gathered only briefly, the next run being what it waits for', async () => {
    const answer = await answering(`/${SUBJECT}/${YEAR}`, YEAR, asAnyone(aStore(row(SUBJECT, YEAR))));

    expect(directives(answer)).toContain('s-maxage=3600');
  });

  it('keeps a miss no longer than the year that is still going', async () => {
    const answer = await answering(`/${SUBJECT}/2019`, '2019', asAnyone(aStore(row(SUBJECT, YEAR))));

    expect(directives(answer)).toContain('s-maxage=3600');
    expect(answer.kind !== 'elsewhere' && answer.headers.get('vary')).toBe('cookie');
  });
});
