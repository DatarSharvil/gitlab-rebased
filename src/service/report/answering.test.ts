import { describe, expect, it } from 'vitest';
import { CORPUS_YEAR, publicCorpus as corpus } from '~/cli/published_data_double';
import { pageHref, SHARE_CARD } from '~/web/components/sitePages';
import { dashboardData } from '~/web/projections/dashboardSources';
import { storyData } from '~/web/projections/storySources';
import { publicReport } from '../serving/publicReport';
import { CACHING, PAGES_VERSION, pagesOf, reportsIn } from '../serving/reports';
import type { Provenance, Store } from '../serving/store';
import { THE_INSTANCE } from '../testing/authorisationDouble';
import { aStore } from '../testing/memoryStore';
import { type Answer, type Answering, answerFor, askedFor } from './answering';

const publicCorpus = publicReport(corpus, 'the public corpus');
const SUBJECT = publicCorpus.user_info.username;
const YEAR = String(CORPUS_YEAR);
const A_FINISHED_YEAR = String(CORPUS_YEAR - 1);
const CAMPAIGN = '?utm_source=share&utm_medium=social';

const GATHERED: Provenance = {
  instanceUrl: THE_INSTANCE.instanceUrl,
  gatheredAt: '2027-01-01T00:00:00.000Z',
};

const saved = (store: Store, year: string, provenance = GATHERED): Promise<void> =>
  reportsIn(store).save(publicCorpus, year, provenance);

const storeOf = async (...years: string[]): Promise<Store> => {
  const store = aStore();

  for (const year of years) await saved(store, year);
  return store;
};

const UNPAGED = {
  subjectId: publicCorpus.user_info.id,
  username: SUBJECT,
  year: YEAR,
  provenance: GATHERED,
  report: publicCorpus,
};

const asAnyone = (store: Store): Answering => ({ reports: reportsIn(store) });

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
  const [, subject] = path.split(/[/?]/);

  return answerFor({ url: new URL(`https://rebased.example.com${path}`), headers }, subject ?? '', rest, deps);
};

describe('what the rest of an address asked for', () => {
  it.each([
    ['a year alone, which is the story of it', '2025', { year: '2025', page: '' }],
    ['a year and a page of it', '2025/dashboard', { year: '2025', page: 'dashboard' }],
    ['a year with nothing after the separator', '2025/', { year: '2025', page: '' }],
    ['a page with nothing after it', '2025/dashboard/', { year: '2025', page: 'dashboard' }],
    ['an embed of a year', '2025/strip.svg', { year: '2025', page: '', embed: 'strip.svg' }],
    ['an embed of the newest year', 'badge.svg', { page: '', embed: 'badge.svg' }],
    ['every card held', 'cards.svg', { page: '', embed: 'cards.svg' }],
  ])('is %s', (_case, rest, expected) => {
    expect(askedFor(rest)).toEqual(expected);
  });

  it.each([
    ['a link carrying only the person', undefined],
    ['something that is not a year', 'last'],
    ['one two digits short of a year', '25'],
    ['a page of no year', 'dashboard'],
    ['a page this site does not have', '2025/bio'],
    ['more path than a page of a year', '2025/dashboard/2024'],
    ['every card held, of one year', '2025/cards.svg'],
    ['an embed this site does not draw', 'banner.svg'],
  ])('is no year and no page, given %s', (_case, rest) => {
    expect(askedFor(rest)).toEqual({ page: '' });
  });
});

describe('what the service answers at a subject’s address', () => {
  it('sends an address carrying only the person to the newest year held of them, campaign and all', async () => {
    const store = await storeOf(A_FINISHED_YEAR, YEAR);

    expect(await answering(`/${SUBJECT}${CAMPAIGN}`, undefined, asAnyone(store))).toEqual({
      kind: 'elsewhere',
      at: `/${SUBJECT}/${YEAR}${CAMPAIGN}`,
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
    const answer = await answering(`/${SUBJECT}/${rest}`, rest, asAnyone(await storeOf(YEAR)));

    expect(answer.kind).toBe('nothing');
    expect(answer.kind === 'nothing' && answer.year).toBeUndefined();
    expect(answer.kind === 'nothing' && answer.years).toEqual([{ year: YEAR, at: `/${SUBJECT}/${YEAR}` }]);
  });

  it('offers the stories of the years it does hold, newest first, at an address no report of theirs is at', async () => {
    const store = await storeOf(A_FINISHED_YEAR, YEAR);
    const answer = await answering(`/${SUBJECT}/2019/dashboard`, '2019/dashboard', asAnyone(store));

    expect(answer.kind).toBe('nothing');
    expect(answer.kind === 'nothing' && answer.year).toBe('2019');
    expect(answer.kind === 'nothing' && answer.years).toEqual([
      { year: YEAR, at: `/${SUBJECT}/${YEAR}` },
      { year: A_FINISHED_YEAR, at: `/${SUBJECT}/${A_FINISHED_YEAR}` },
    ]);
  });

  it('offers each year held on a page at that page of it, newest first', async () => {
    const store = await storeOf(A_FINISHED_YEAR, YEAR);
    const answer = await answering(`/${SUBJECT}/${YEAR}/dashboard`, `${YEAR}/dashboard`, asAnyone(store));

    expect(answer.kind === 'page' && answer.years).toEqual([
      { year: YEAR, at: `/${SUBJECT}/${YEAR}/dashboard` },
      { year: A_FINISHED_YEAR, at: `/${SUBJECT}/${A_FINISHED_YEAR}/dashboard` },
    ]);
  });

  it('serves a year held from before 2025, which no run gathers any more', async () => {
    const answer = await answering(`/${SUBJECT}/2024`, '2024', asAnyone(await storeOf('2024')));

    expect(answer.kind === 'page' && answer.served.year).toBe('2024');
  });

  it('answers with the page at the one address that page has', async () => {
    const answer = await answering(`/${SUBJECT}/${YEAR}/dashboard`, `${YEAR}/dashboard`, asAnyone(await storeOf(YEAR)));

    expect(answer.kind).toBe('page');
    expect(answer.kind === 'page' && answer.page).toBe('dashboard');
    expect(answer.kind === 'page' && answer.base).toBe(`/${SUBJECT}/${YEAR}`);
  });

  it.each([
    ['a username spelled another way', `/${SUBJECT.toUpperCase()}/${YEAR}/dashboard`, `${YEAR}/dashboard`],
    ['a path ending in a separator', `/${SUBJECT}/${YEAR}/dashboard/`, `${YEAR}/dashboard/`],
  ])('sends %s to the one address that page has, campaign and all', async (_case, path, rest) => {
    expect(await answering(`${path}${CAMPAIGN}`, rest, asAnyone(await storeOf(YEAR)))).toEqual({
      kind: 'elsewhere',
      at: `/${SUBJECT}/${YEAR}/dashboard${CAMPAIGN}`,
    });
  });

  it('answers the share card’s address with the story it is drawn off', async () => {
    const card = `${YEAR}/${SHARE_CARD}`;
    const answer = await answering(`/${SUBJECT}/${card}`, card, asAnyone(await storeOf(YEAR)));

    expect(answer.kind === 'page' && answer.served.data).toEqual(storyData(publicCorpus));
  });

  it('previews the page on the host it was asked at, behind a proxy', async () => {
    const behindAProxy = new URL(`http://localhost:4321/${SUBJECT}/${YEAR}`);
    const headers = new Headers({ host: 'rebased.example.com' });
    const answer = await answerFor({ url: behindAProxy, headers }, SUBJECT, YEAR, asAnyone(await storeOf(YEAR)));

    expect(answer.kind === 'page' && answer.previewImage).toMatch(
      new RegExp(`^https://rebased\\.example\\.com/${SUBJECT}/${YEAR}/rebased\\.png\\?v=\\w+$`),
    );
  });

  it.each([
    ['the person alone', `/${SUBJECT}`, undefined],
    ['the year', `/${SUBJECT}/${YEAR}`, YEAR],
    ['its share card', `/${SUBJECT}/${YEAR}/${SHARE_CARD}`, `${YEAR}/${SHARE_CARD}`],
  ])('answers %s of a year its subject has not asked for as it would were none held', async (_case, path, rest) => {
    const unasked = aStore();

    await reportsIn(unasked).save(publicCorpus, YEAR, GATHERED, 'unrevealed');

    expect(await answering(path, rest, asAnyone(unasked))).toEqual(await answering(path, rest, asAnyone(aStore())));
  });

  it('sends a reader to the year the store answered with, rather than the year they asked for', async () => {
    const store = await storeOf(YEAR);
    const answeringWith: Store = { ...store, pageOf: (_subject, _year, page) => store.pageOf(SUBJECT, YEAR, page) };

    expect(await answering(`/${SUBJECT}/2019`, '2019', asAnyone(answeringWith))).toEqual({
      kind: 'elsewhere',
      at: `/${SUBJECT}/${YEAR}`,
    });
  });
});

describe('what the service answers at an embed’s address', () => {
  it('answers an embed of the newest year with that year’s story, at the address it was asked at', async () => {
    const answer = await answering(
      `/${SUBJECT}/strip.svg`,
      'strip.svg',
      asAnyone(await storeOf(A_FINISHED_YEAR, YEAR)),
    );

    expect(answer.kind === 'embed' && answer.embed).toBe('strip.svg');
    expect(answer.kind === 'embed' && answer.served.map(({ year }) => year)).toEqual([YEAR]);
    expect(answer.kind === 'embed' && answer.served[0]?.data).toEqual(storyData(publicCorpus));
  });

  it('answers an embed of a year with that year, and every card held with every year, newest first', async () => {
    const store = await storeOf(A_FINISHED_YEAR, YEAR);
    const ofAYear = await answering(
      `/${SUBJECT}/${A_FINISHED_YEAR}/mini.svg`,
      `${A_FINISHED_YEAR}/mini.svg`,
      asAnyone(store),
    );
    const every = await answering(`/${SUBJECT}/cards.svg`, 'cards.svg', asAnyone(store));

    expect(ofAYear.kind === 'embed' && ofAYear.served.map(({ year }) => year)).toEqual([A_FINISHED_YEAR]);
    expect(every.kind === 'embed' && every.served.map(({ year }) => year)).toEqual([YEAR, A_FINISHED_YEAR]);
  });

  it.each([
    ['nobody it holds', '/someone-else/strip.svg', 'strip.svg', [YEAR]],
    ['a year it holds none of', `/${SUBJECT}/2019/badge.svg`, '2019/badge.svg', [YEAR]],
    ['a person it holds no year of', `/${SUBJECT}/cards.svg`, 'cards.svg', []],
  ])('holds nothing for %s, offering no years', async (_case, path, rest, held) => {
    const answer = await answering(path, rest, asAnyone(await storeOf(...held)));

    expect(answer).toMatchObject({ kind: 'nothing', years: [] });
  });

  it('sends another spelling of the person to theirs rather than answer it', async () => {
    const answer = await answering(`/${SUBJECT.toUpperCase()}/card.svg`, 'card.svg', asAnyone(await storeOf(YEAR)));

    expect(answer).toEqual({ kind: 'elsewhere', at: `/${SUBJECT}/card.svg` });
  });

  it('tags an embed as it tags the page, and answers one it carries the tag of as unchanged', async () => {
    const deployed = { reports: reportsIn(await storeOf(YEAR)), deploy: 'a-deploy' };
    const first = await answering(`/${SUBJECT}/strip.svg`, 'strip.svg', deployed);
    const etag = first.kind === 'embed' ? (first.headers.get('etag') ?? '') : '';
    const again = await answering(
      `/${SUBJECT}/strip.svg`,
      'strip.svg',
      deployed,
      new Headers({ 'if-none-match': etag }),
    );

    expect(etag).toMatch(/^W\/"[^"]+"$/);
    expect(first.kind === 'embed' && first.headers.get('cache-control')).toBe(CACHING);
    expect(again.kind).toBe('unchanged');
  });
});

describe('what a page of a report is answered out of', () => {
  const PATH = `/${SUBJECT}/${YEAR}/dashboard`;
  const REST = `${YEAR}/dashboard`;
  const asTheForkComputesIt = dashboardData(publicCorpus);
  const served = (answer: Answer) => (answer.kind === 'page' ? answer.served : undefined);

  it('is its own page data, as the fork computes it, and no report', async () => {
    const { store: watching, asked } = watched(await storeOf(YEAR));

    expect(served(await answering(PATH, REST, asAnyone(watching)))?.data).toEqual(asTheForkComputesIt);
    expect(asked).not.toContain('find');
  });

  it('is page data computed again where it was computed by another version, once, and read after', async () => {
    const store = await storeOf(YEAR);
    const stamp = { subjectId: publicCorpus.user_info.id, year: YEAR, gatheredAt: GATHERED.gatheredAt };

    await store.savePages(stamp, { ...pagesOf(publicCorpus), version: `before-${PAGES_VERSION}` });
    const first = watched(store);
    const answered = served(await answering(PATH, REST, asAnyone(first.store)));
    const after = watched(store);

    await answering(`/${SUBJECT}/${YEAR}`, YEAR, asAnyone(after.store));

    expect(answered?.data).toEqual(asTheForkComputesIt);
    expect(first.asked.filter((name) => name === 'find')).toHaveLength(1);
    expect(after.asked).not.toContain('find');
  });

  it('is computed again once however many of its pages are asked for before it is', async () => {
    const { store, asked } = watched(aStore(UNPAGED));
    const pages = ['', 'dashboard', 'data'].map((page) => [pageHref(`/${SUBJECT}/${YEAR}`, page), [YEAR, page].filter(Boolean).join('/')]); // biome-ignore format: one list a line

    await Promise.all(pages.map(([path, rest]) => answering(path, rest, asAnyone(store))));

    expect(asked.filter((name) => name === 'find')).toHaveLength(1);
  });

  it('is computed for a report stored before there was page data', async () => {
    expect(served(await answering(PATH, REST, asAnyone(aStore(UNPAGED))))?.data).toEqual(asTheForkComputesIt); // biome-ignore format: one assertion a line
  });
});

describe('what a cache may do with what the service answered', () => {
  const directives = (answer: Awaited<ReturnType<typeof answerFor>>): string[] => {
    if (answer.kind === 'elsewhere') throw new Error('a redirect carries no headers of its own');
    return (answer.headers.get('cache-control') ?? '').split(',').map((directive) => directive.trim());
  };

  it('lets a shared cache keep the page at an address', async () => {
    const answer = await answering(`/${SUBJECT}/${YEAR}`, YEAR, asAnyone(await storeOf(YEAR)));

    expect(directives(answer)).toContain('public');
    expect(answer.kind !== 'elsewhere' && answer.headers.get('vary')).toBe('cookie, host');
  });

  it.each([
    ['a finished year', A_FINISHED_YEAR],
    ['the year still going', YEAR],
  ])('keeps %s an hour at most, a year taken down being gone from a cache within one', async (_case, year) => {
    const answer = await answering(`/${SUBJECT}/${year}`, year, asAnyone(await storeOf(year)));

    expect(directives(answer)).toContain('s-maxage=3600');
    expect(directives(answer)).toContain('max-age=0');
  });

  it('keeps a miss no longer than the year that is still going', async () => {
    const answer = await answering(`/${SUBJECT}/2019`, '2019', asAnyone(await storeOf(YEAR)));

    expect(directives(answer)).toContain('s-maxage=3600');
    expect(answer.kind !== 'elsewhere' && answer.headers.get('vary')).toBe('cookie, host');
  });
});

describe('what a reader’s browser revalidates a page it holds against', () => {
  const A_DEPLOY = 'a-deploy';
  const PATH = `/${SUBJECT}/${YEAR}/dashboard`;
  const REST = `${YEAR}/dashboard`;

  const deployed = (store: Store, deploy = A_DEPLOY): Answering => ({ reports: reportsIn(store), deploy });

  const tagOf = async (store: Store, deploy = A_DEPLOY): Promise<string> => {
    const answer = await answering(PATH, REST, deployed(store, deploy));

    if (answer.kind !== 'page') throw new Error(`the page was answered ${answer.kind}`);
    return answer.headers.get('etag') ?? '';
  };

  const holding = (etag: string) => new Headers({ 'if-none-match': etag });

  it('answers a page it carries the tag of as unchanged, asking the store one thing and never for the report', async () => {
    const etag = await tagOf(await storeOf(YEAR));
    const { store, asked } = watched(await storeOf(YEAR));
    const answer = await answering(PATH, REST, deployed(store), holding(etag));

    expect(etag).toMatch(/^W\/"[^"]+"$/);
    expect(answer.kind).toBe('unchanged');
    expect(asked).toEqual(['stampOf']);
    expect(answer.kind === 'unchanged' && Object.fromEntries(answer.headers)).toEqual({
      etag,
      'cache-control': CACHING,
      vary: 'cookie, host',
    });
  });

  it.each([
    ['among others', (etag: string) => `"another", ${etag}`],
    ['compared weakly, as the tag a compressed page came with', (etag: string) => etag.replace(/^W\//, '')],
    ['as any tag at all', () => '*'],
  ])('answers one held %s as unchanged', async (_case, held) => {
    const store = await storeOf(YEAR);

    expect((await answering(PATH, REST, deployed(store), holding(held(await tagOf(store))))).kind).toBe('unchanged');
  });

  it('answers the share card it carries the tag of as unchanged', async () => {
    const card = `${YEAR}/${SHARE_CARD}`;
    const store = await storeOf(YEAR);
    const answer = await answering(`/${SUBJECT}/${card}`, card, deployed(store), holding(await tagOf(store)));

    expect(answer.kind).toBe('unchanged');
  });

  it('tags it anew when the year is gathered again', async () => {
    const store = await storeOf(YEAR);
    const before = await tagOf(store);

    await saved(store, YEAR, { ...GATHERED, gatheredAt: '2027-02-01T00:00:00.000Z' });

    expect(await tagOf(store)).not.toBe(before);
    expect((await answering(PATH, REST, deployed(store), holding(before))).kind).toBe('page');
  });

  it('tags it anew in another deploy, which may render it anew', async () => {
    const store = await storeOf(YEAR);
    const before = await tagOf(store);

    expect(await tagOf(store, 'the-next-deploy')).not.toBe(before);
    expect((await answering(PATH, REST, deployed(store, 'the-next-deploy'), holding(before))).kind).toBe('page');
  });

  it('tags it anew when another year is held, the page offering every year held', async () => {
    const store = await storeOf(YEAR);
    const before = await tagOf(store);

    await saved(store, A_FINISHED_YEAR);

    expect(await tagOf(store)).not.toBe(before);
  });

  it('tags it anew when another year is gathered again, the page naming how far each goes', async () => {
    const store = await storeOf(YEAR, A_FINISHED_YEAR);
    const before = await tagOf(store);

    await saved(store, A_FINISHED_YEAR, { ...GATHERED, gatheredAt: '2027-02-01T00:00:00.000Z' });

    expect(await tagOf(store)).not.toBe(before);
    expect((await answering(PATH, REST, deployed(store), holding(before))).kind).toBe('page');
  });

  it('answers a year taken down as nothing held, whatever tag the reader holds', async () => {
    const store = await storeOf(YEAR);
    const etag = await tagOf(store);

    await store.takeDown({ subjectId: publicCorpus.user_info.id, username: SUBJECT, year: YEAR });

    expect((await answering(PATH, REST, deployed(store), holding(etag))).kind).toBe('nothing');
  });

  it('sends an address that is not the page’s own to that address, whatever tag the reader holds', async () => {
    const store = await storeOf(YEAR);
    const etag = await tagOf(store);
    const answer = await answering(`/${SUBJECT.toUpperCase()}/${REST}`, REST, deployed(store), holding(etag));

    expect(answer).toEqual({ kind: 'elsewhere', at: PATH });
  });

  it('tags nothing where no deploy is named, a server reloading its code in place', async () => {
    const store = await storeOf(YEAR);
    const answer = await answering(PATH, REST, asAnyone(store), holding('*'));

    expect(answer.kind).toBe('page');
    expect(answer.kind === 'page' && answer.headers.has('etag')).toBe(false);
  });
});
