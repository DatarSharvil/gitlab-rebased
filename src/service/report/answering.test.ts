import { describe, expect, it } from 'vitest';
import type { PublishedData } from '~/cli/published_data';
import { CORPUS_YEAR, publicCorpus } from '~/cli/published_data_double';
import { pageHref } from '~/web/components/sitePages';
import { codeData } from '~/web/projections/codeSources';
import { impactData } from '~/web/projections/impactSources';
import { CACHING, pagesOf } from '../serving/reports';
import type { Provenance, Store, StoredReport } from '../serving/store';
import { accountIn } from '../serving/viewing';
import { THE_INSTANCE } from '../testing/authorisationDouble';
import { aStore, NO_PAGES } from '../testing/memoryStore';
import { type Answer, type Answering, answerFor, askedFor } from './answering';

const PAGES = ['', 'overview', 'stats', 'social', 'code', 'impact'];

const SUBJECT = publicCorpus.user_info.username;
const YEAR = String(CORPUS_YEAR);
const A_FINISHED_YEAR = String(CORPUS_YEAR - 1);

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

const asAnyone = (store: Store): Answering => ({ store });

const watched = (store: Store): { store: Store; asked: string[] } => {
  const asked: string[] = [];
  const calling =
    (name: string, held: unknown) =>
    (...args: unknown[]) => {
      asked.push(name);
      return Reflect.apply(held as (...args: unknown[]) => unknown, store, args);
    };
  const each = Object.entries(store).map(([name, held]) => [name, calling(name, held)]);

  return { store: Object.fromEntries(each) as Store, asked };
};

const answering = (path: string, rest: string | undefined, deps: Answering, headers = new Headers()) => {
  const [, subject] = path.split('/');

  return answerFor({ url: new URL(`https://rebased.example.com${path}`), headers }, subject ?? '', rest, deps);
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
    const store = aStore(row(SUBJECT, YEAR));
    const answeringWith: Store = { ...store, pageOf: (_subject, _year, page) => store.pageOf(SUBJECT, YEAR, page) };

    expect(await answering(`/${SUBJECT}/2019`, '2019', asAnyone(answeringWith))).toEqual({
      kind: 'elsewhere',
      at: `/${SUBJECT}/${YEAR}`,
    });
  });
});

describe('what a page of a report is answered out of', () => {
  const PATH = `/${SUBJECT}/${YEAR}/code`;
  const REST = `${YEAR}/code`;
  const asTheForkComputesIt = codeData(reportOf(SUBJECT));
  const served = (answer: Answer) => (answer.kind === 'page' ? answer.served : undefined);

  it('is its own page data, as the fork computes it, and no report', async () => {
    const store = aStore();

    await store.save(row(SUBJECT, YEAR), await pagesOf(row(SUBJECT, YEAR)));
    const { store: watching, asked } = watched(store);

    expect(served(await answering(PATH, REST, asAnyone(watching)))?.data).toEqual(asTheForkComputesIt);
    expect(asked).not.toContain('find');
  });

  it('is page data computed again where it was computed by another version, once, and read after', async () => {
    const store = aStore();

    await store.save(row(SUBJECT, YEAR), { ...(await pagesOf(row(SUBJECT, YEAR))), version: 'an-earlier-version' });
    const first = watched(store);
    const answered = served(await answering(PATH, REST, asAnyone(first.store)));
    const after = watched(store);

    await answering(`/${SUBJECT}/${YEAR}`, YEAR, asAnyone(after.store));

    expect(answered?.data).toEqual(asTheForkComputesIt);
    expect(first.asked.filter((name) => name === 'find')).toHaveLength(1);
    expect(after.asked).not.toContain('find');
  });

  it('is computed again once however many of its pages are asked for before it is', async () => {
    const { store, asked } = watched(aStore(row(SUBJECT, YEAR)));
    const pages = ['', 'overview', 'code'].map((page) => [pageHref(`/${SUBJECT}/${YEAR}`, page), [YEAR, page].filter(Boolean).join('/')]); // biome-ignore format: one list a line

    await Promise.all(pages.map(([path, rest]) => answering(path, rest, asAnyone(store))));

    expect(asked.filter((name) => name === 'find')).toHaveLength(1);
  });

  it('is computed for a report stored before there was page data', async () => {
    expect(served(await answering(PATH, REST, asAnyone(aStore(row(SUBJECT, YEAR)))))?.data).toEqual(asTheForkComputesIt); // biome-ignore format: one assertion a line
  });

  it('offers Impact without a graph what gathering one costs, and shows the graph once it lands', async () => {
    const { network_graph: _, ...ungraphed } = reportOf(SUBJECT);
    const stored = { ...row(SUBJECT, YEAR), report: ungraphed };
    const graph = { gatheredAt: '2027-01-02T00:00:00.000Z', graph: publicCorpus.network_graph };
    const store = aStore();
    const impact = async () => served(await answering(`/${SUBJECT}/${YEAR}/impact`, `${YEAR}/impact`, asAnyone(store)));

    await store.save(stored, await pagesOf(stored));
    const before = await impact();
    const saved = { subjectId: stored.subjectId, year: YEAR, reportGatheredAt: GATHERED.gatheredAt, ...graph };

    await store.saveGraph(saved, await pagesOf({ ...stored, graph }));
    const after = await impact();

    expect(before?.requestsForAGraph).toBeGreaterThan(0);
    expect(after?.requestsForAGraph).toBeUndefined();
    expect(after?.graphAt).toBe(graph.gatheredAt);
    expect(after?.data).toEqual(impactData(reportOf(SUBJECT)));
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

  it.each([
    ['a finished year', A_FINISHED_YEAR],
    ['the year still going', YEAR],
  ])('keeps %s an hour at most, a year taken down being gone from a cache within one', async (_case, year) => {
    const answer = await answering(`/${SUBJECT}/${year}`, year, asAnyone(aStore(row(SUBJECT, year))));

    expect(directives(answer)).toContain('s-maxage=3600');
    expect(directives(answer)).toContain('max-age=0');
  });

  it('keeps a miss no longer than the year that is still going', async () => {
    const answer = await answering(`/${SUBJECT}/2019`, '2019', asAnyone(aStore(row(SUBJECT, YEAR))));

    expect(directives(answer)).toContain('s-maxage=3600');
    expect(answer.kind !== 'elsewhere' && answer.headers.get('vary')).toBe('cookie');
  });
});

describe('what a reader’s browser revalidates a page it holds against', () => {
  const A_DEPLOY = 'a-deploy';
  const PATH = `/${SUBJECT}/${YEAR}/code`;
  const REST = `${YEAR}/code`;

  const tagOf = async (store: Store, deploy = A_DEPLOY): Promise<string> => {
    const answer = await answering(PATH, REST, { store, deploy });

    if (answer.kind !== 'page') throw new Error(`the page was answered ${answer.kind}`);
    return answer.headers.get('etag') ?? '';
  };

  const holding = (etag: string) => new Headers({ 'if-none-match': etag });

  it('answers a page it carries the tag of as unchanged, asking the store one thing and never for the report', async () => {
    const etag = await tagOf(aStore(row(SUBJECT, YEAR)));
    const { store, asked } = watched(aStore(row(SUBJECT, YEAR)));
    const answer = await answering(PATH, REST, { store, deploy: A_DEPLOY }, holding(etag));

    expect(etag).toMatch(/^W\/"[^"]+"$/);
    expect(answer.kind).toBe('unchanged');
    expect(asked).toEqual(['stampOf']);
    expect(answer.kind === 'unchanged' && Object.fromEntries(answer.headers)).toEqual({
      etag,
      'cache-control': CACHING,
      vary: 'cookie',
    });
  });

  it.each([
    ['among others', (etag: string) => `"another", ${etag}`],
    ['compared weakly, as the tag a compressed page came with', (etag: string) => etag.replace(/^W\//, '')],
    ['as any tag at all', () => '*'],
  ])('answers one held %s as unchanged', async (_case, held) => {
    const store = aStore(row(SUBJECT, YEAR));

    expect((await answering(PATH, REST, { store, deploy: A_DEPLOY }, holding(held(await tagOf(store))))).kind).toBe(
      'unchanged',
    );
  });

  it('tags it anew when the year is gathered again', async () => {
    const store = aStore(row(SUBJECT, YEAR));
    const before = await tagOf(store);

    await store.save(
      { ...row(SUBJECT, YEAR), provenance: { ...GATHERED, gatheredAt: '2027-02-01T00:00:00.000Z' } },
      NO_PAGES,
    );

    expect(await tagOf(store)).not.toBe(before);
    expect((await answering(PATH, REST, { store, deploy: A_DEPLOY }, holding(before))).kind).toBe('page');
  });

  it('tags it anew in another deploy, which may render it anew', async () => {
    const store = aStore(row(SUBJECT, YEAR));
    const before = await tagOf(store);

    expect(await tagOf(store, 'the-next-deploy')).not.toBe(before);
    expect((await answering(PATH, REST, { store, deploy: 'the-next-deploy' }, holding(before))).kind).toBe('page');
  });

  it('tags it anew when another year is held, the page offering every year held', async () => {
    const store = aStore(row(SUBJECT, YEAR));
    const before = await tagOf(store);

    await store.save(row(SUBJECT, A_FINISHED_YEAR), NO_PAGES);

    expect(await tagOf(store)).not.toBe(before);
  });

  it('answers a year taken down as nothing held, whatever tag the reader holds', async () => {
    const store = aStore(row(SUBJECT, YEAR));
    const etag = await tagOf(store);

    await store.takeDown({ subjectId: row(SUBJECT, YEAR).subjectId, username: SUBJECT, year: YEAR });

    expect((await answering(PATH, REST, { store, deploy: A_DEPLOY }, holding(etag))).kind).toBe('nothing');
  });

  it('sends an address that is not the page’s own to that address, whatever tag the reader holds', async () => {
    const store = aStore(row(SUBJECT, YEAR));
    const etag = await tagOf(store);
    const answer = await answering(
      `/${SUBJECT.toUpperCase()}/${REST}`,
      REST,
      { store, deploy: A_DEPLOY },
      holding(etag),
    );

    expect(answer).toEqual({ kind: 'elsewhere', at: PATH });
  });

  it('tags nothing where no deploy is named, a server reloading its code in place', async () => {
    const store = aStore(row(SUBJECT, YEAR));
    const answer = await answering(PATH, REST, { store }, holding('*'));

    expect(answer.kind).toBe('page');
    expect(answer.kind === 'page' && answer.headers.has('etag')).toBe(false);
  });
});
