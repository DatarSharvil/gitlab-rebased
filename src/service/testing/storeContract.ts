import { describe, expect, it } from 'vitest';
import { MERGE_REQUEST_VARIANTS } from '~/cli/merge_request/merge_request_variants';
import type { PublishedData } from '~/cli/published_data';
import { publicCorpus, publishedCorpus } from '~/cli/published_data_double';
import { savedSet, storedGraph, storedReportWith } from '../serving/provenance';
import type { PublicReport } from '../serving/publicReport';
import type { GatherRun, Pages, SavedGraph, Store, StoredReport } from '../serving/store';
import { NO_PAGES } from './memoryStore';
import { GATHERED } from './storeDouble';

type Holding = (...reports: StoredReport[]) => Promise<Store>;

type Sets = Record<string, Record<string, unknown>>;

const carrying = (file: string, set: string, held: unknown): [string, PublishedData] => {
  const sets = publicCorpus as unknown as Sets;

  return [`${file}.${set}`, { ...sets, [file]: { ...sets[file], [set]: held } } as unknown as PublishedData];
};

const fromThePrivateCorpus = (file: string, set: string): [string, PublishedData] =>
  carrying(file, set, (publishedCorpus as unknown as Sets)[file][set]);

const CARRYING_PRIVATE_WORK: [string, PublishedData][] = [
  carrying('run_capabilities', 'privateWork', true),
  fromThePrivateCorpus('issues', 'privateIssues'),
  fromThePrivateCorpus('epics', 'privateEpics'),
  ...MERGE_REQUEST_VARIANTS.map(({ file }) => fromThePrivateCorpus(file, 'privateMergeRequests')),
  fromThePrivateCorpus('network_graph', 'issues'),
  fromThePrivateCorpus('network_graph', 'mergeRequests'),
  fromThePrivateCorpus('network_graph', 'epics'),
  carrying('user_details', 'privateRecordsAddedLater', [{}]),
  [
    'network_graph.issues.privateRecordsAddedLater',
    carrying('network_graph', 'issues', [
      { ...publicCorpus.network_graph.issues[0], privateRecordsAddedLater: [{}] },
    ])[1],
  ],
];

const report = (over: Partial<StoredReport> = {}): StoredReport => ({
  subjectId: 'gid://gitlab/User/1',
  username: 'alice',
  year: '2026',
  provenance: GATHERED,
  report: { user_info: { username: 'alice' } },
  ...over,
});

const run = (over: Partial<GatherRun> = {}): GatherRun => ({
  id: 'the-run',
  username: 'alice',
  year: '2026',
  instanceUrl: 'https://gitlab.example.com',
  startedAt: '2027-01-02T03:04:05.000Z',
  sets: 0,
  ...over,
});

export const theStoreContract = (holding: Holding): void => {
  const kept = async (...runs: GatherRun[]): Promise<Store> => {
    const store = await holding();

    for (const one of runs) await store.keep(one);
    return store;
  };

  describe('the reports it holds', () => {
    it('holds one for more than one subject and more than one year, and finds each', async () => {
      const held = await holding(
        report(),
        report({ subjectId: 'gid://gitlab/User/1', year: '2025' }),
        report({ subjectId: 'gid://gitlab/User/2', username: 'bob' }),
      );

      expect((await held.find('alice', '2026'))?.report).toEqual(report().report);
      expect((await held.find('alice', '2025'))?.year).toBe('2025');
      expect((await held.find('bob', '2026'))?.subjectId).toBe('gid://gitlab/User/2');
    });

    it('finds a subject however the URL spelled the username, and answers in the account’s spelling', async () => {
      const held = await holding(report({ username: 'Alice' }));

      expect((await held.find('ALICE', '2026'))?.username).toBe('Alice');
    });

    it.each([
      ['a subject it holds no report for', 'carol', '2026'],
      ['a year it holds none of', 'alice', '2019'],
      ['no year at all', 'alice', ''],
      ['one that is not a year', 'alice', 'last'],
    ])('gives nothing for %s, so the service has a miss to answer with', async (_case, subject, year) => {
      const held = await holding(report());

      expect(await held.find(subject, year)).toBeUndefined();
    });

    it('gives back what the run recorded about itself', async () => {
      const held = await holding(report());

      expect((await held.find('alice', '2026'))?.provenance).toEqual(GATHERED);
    });

    it('moves a renamed subject’s report to the new name rather than keeping both', async () => {
      const held = await holding(report(), report({ username: 'alison' }));

      expect(await held.find('alice', '2026')).toBeUndefined();
      expect((await held.find('alison', '2026'))?.subjectId).toBe(report().subjectId);
      expect(await held.list()).toHaveLength(1);
    });

    it('replaces a year’s report when it is gathered again', async () => {
      const held = await holding(report(), report({ report: { user_info: { username: 'alice' }, issues: [] } }));

      expect((await held.find('alice', '2026'))?.report).toEqual({ user_info: { username: 'alice' }, issues: [] });
      expect(await held.list()).toHaveLength(1);
    });

    it('resolves a released username to the report gathered most recently under it', async () => {
      const earlier = { ...GATHERED, gatheredAt: '2027-01-01T00:00:00.000Z' };
      const later = { ...GATHERED, gatheredAt: '2027-06-01T00:00:00.000Z' };
      const held = await holding(
        report({ subjectId: 'gid://gitlab/User/2', provenance: later }),
        report({ subjectId: 'gid://gitlab/User/1', provenance: earlier }),
      );

      expect((await held.find('alice', '2026'))?.subjectId).toBe('gid://gitlab/User/2');
    });

    it('orders them by when they were gathered, whatever shape the timestamp arrived in', async () => {
      const gatheredAt = (at: string) => ({ ...GATHERED, gatheredAt: at });
      const held = await holding(
        report({ subjectId: 'gid://gitlab/User/1', provenance: gatheredAt('2027-06-01T00:00:00.000Z') }),
        report({ subjectId: 'gid://gitlab/User/2', provenance: gatheredAt('Fri, 31 Dec 2027 12:00:00 GMT') }),
      );

      expect((await held.find('alice', '2026'))?.subjectId).toBe('gid://gitlab/User/2');
    });

    it('refuses a gathered-at it could not have ordered them by, rather than storing one', async () => {
      await expect(holding(report({ provenance: { ...GATHERED, gatheredAt: 'last tuesday' } }))).rejects.toThrow(
        'not a timestamp',
      );
    });

    it('names every report it holds, as the addresses they answer at', async () => {
      const held = await holding(report(), report({ subjectId: 'gid://gitlab/User/2', username: 'bob', year: '2025' }));

      expect(await held.list()).toEqual([
        { subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026' },
        { subjectId: 'gid://gitlab/User/2', username: 'bob', year: '2025' },
      ]);
    });

    it.each(CARRYING_PRIVATE_WORK)('refuses a report carrying private work in %s, naming it', async (where, sent) => {
      const held = await holding();

      const smuggled = sent as unknown as PublicReport;

      await expect(async () => held.save(storedReportWith(smuggled, '2026', GATHERED), NO_PAGES)).rejects.toThrow(
        where,
      );
      expect(await held.list()).toEqual([]);
    });
  });

  describe('the graph it holds beside a report', () => {
    const LATER = '2027-01-02T04:04:05.000Z';
    const GRAPH = { epics: [], issues: [], mergeRequests: [] };
    const graphOf = (over: Partial<SavedGraph> = {}): SavedGraph => ({ subjectId: 'gid://gitlab/User/1', year: '2026', reportGatheredAt: GATHERED.gatheredAt, gatheredAt: LATER, graph: GRAPH, ...over }); // biome-ignore format: one graph a line

    it('finds the report with the graph gathered of it, and says when that was without reading either', async () => {
      const held = await holding(report(), report({ year: '2025' }));

      expect(await held.saveGraph(graphOf(), NO_PAGES)).toBe(true);
      expect(await held.find('ALICE', '2026')).toEqual({ ...report(), graph: { gatheredAt: LATER, graph: GRAPH } });
      expect((await held.stampOf('alice', '2026'))?.graphAt).toBe(LATER);
      expect((await held.find('alice', '2025'))?.graph).toBeUndefined();
      expect((await held.stampOf('alice', '2025'))?.graphAt).toBeUndefined();
    });

    it.each([
      ['no report of the year', [], graphOf()],
      ['a report gathered at another time', [report()], graphOf({ reportGatheredAt: LATER })],
      ['another account’s report', [report()], graphOf({ subjectId: 'gid://gitlab/User/2' })],
    ])('saves none where it holds %s, saying so', async (_case, reports, graph) => {
      const held = await holding(...reports);

      expect(await held.saveGraph(graph, NO_PAGES)).toBe(false);
      expect((await held.find('alice', '2026'))?.graph).toBeUndefined();
    });

    it('lets go of the graph when a report of the year is stored again, a graph describing one report', async () => {
      const held = await holding(report());

      await held.saveGraph(graphOf(), NO_PAGES);
      await held.save(report({ provenance: { ...GATHERED, gatheredAt: LATER } }), NO_PAGES);

      expect((await held.find('alice', '2026'))?.graph).toBeUndefined();
    });

    it('refuses a graph carrying private work, naming where', () => {
      expect(() => storedGraph(1, '2026', LATER, new Date(LATER), { ...GRAPH, issues: [{ isPrivate: true }] })).toThrow('network_graph.issues'); // biome-ignore format: one case a line
    });
  });

  describe('the page data it holds beside a report', () => {
    const LATER = '2027-01-02T04:04:05.000Z';
    const PAGES: Pages = { version: 'v1', byPage: { '': { story: [1] }, code: { ci: [2] } } };
    const AGAIN: Pages = { version: 'v2', byPage: { '': { story: [3] } } };
    const ITS_STAMP = { subjectId: 'gid://gitlab/User/1', year: '2026', gatheredAt: GATHERED.gatheredAt };
    const graph: SavedGraph = { subjectId: 'gid://gitlab/User/1', year: '2026', reportGatheredAt: GATHERED.gatheredAt, gatheredAt: LATER, graph: {} }; // biome-ignore format: one graph a line
    const pageOf = async (store: Store, page: string) => (await store.pageOf('ALICE', '2026', page))?.page;

    it('finds one page’s data with the report it was computed from, and the version that computed it', async () => {
      const held = await holding();

      await held.save(report(), PAGES);

      expect(await held.pageOf('alice', '2026', 'code')).toEqual({
        subjectId: 'gid://gitlab/User/1',
        username: 'alice',
        year: '2026',
        provenance: GATHERED,
        page: { version: 'v1', computed: { ci: [2] } },
      });
    });

    it.each([
      ['a subject it holds no report for', 'carol', '2026'],
      ['a year it holds none of', 'alice', '2025'],
    ])('finds nothing of %s', async (_case, subject, year) => {
      const held = await holding();

      await held.save(report(), PAGES);

      expect(await held.pageOf(subject, year, 'code')).toBeUndefined();
    });

    it('finds the report and no data of a page it was stored without', async () => {
      const held = await holding(report());

      expect(await held.pageOf('alice', '2026', 'code')).toEqual(expect.objectContaining({ year: '2026', page: undefined })); // biome-ignore format: one assertion a line
    });

    it('lets go of every page’s data when the report is stored again, the new one bringing its own', async () => {
      const held = await holding();

      await held.save(report(), PAGES);
      await held.save(report({ provenance: { ...GATHERED, gatheredAt: LATER } }), AGAIN);

      expect(await pageOf(held, '')).toEqual({ version: 'v2', computed: { story: [3] } });
      expect(await pageOf(held, 'code')).toBeUndefined();
    });

    it('saves page data computed again while the report stands as it was computed from, and only then', async () => {
      const held = await holding(report());

      expect(await held.savePages({ ...ITS_STAMP, gatheredAt: LATER }, PAGES)).toBe(false);
      expect(await pageOf(held, 'code')).toBeUndefined();
      expect(await held.savePages(ITS_STAMP, PAGES)).toBe(true);
      expect(await pageOf(held, 'code')).toEqual({ version: 'v1', computed: { ci: [2] } });
      expect(await held.savePages(ITS_STAMP, AGAIN)).toBe(true);
      expect(await pageOf(held, 'code')).toBeUndefined();
    });

    it('takes the page data computed with a graph as the graph lands, and none computed without it after', async () => {
      const held = await holding();

      await held.save(report(), PAGES);

      expect(await held.saveGraph(graph, AGAIN)).toBe(true);
      expect(await held.pageOf('alice', '2026', '')).toEqual(expect.objectContaining({ graphAt: LATER, page: { version: 'v2', computed: { story: [3] } } })); // biome-ignore format: one assertion a line
      expect(await held.savePages(ITS_STAMP, PAGES)).toBe(false);
      expect(await held.savePages({ ...ITS_STAMP, graphAt: LATER }, PAGES)).toBe(true);
    });

    it('keeps a report’s page data where its graph is refused', async () => {
      const held = await holding();

      await held.save(report(), PAGES);

      expect(await held.saveGraph({ ...graph, reportGatheredAt: LATER }, AGAIN)).toBe(false);
      expect(await pageOf(held, 'code')).toEqual({ version: 'v1', computed: { ci: [2] } });
    });
  });

  describe('the years it holds of a subject', () => {
    it('names them newest first', async () => {
      const held = await holding(
        report({ year: '2025' }),
        report({ year: '2026' }),
        report({ subjectId: 'gid://gitlab/User/2', username: 'bob', year: '2024' }),
      );

      expect(await held.yearsFor('alice')).toEqual(['2026', '2025']);
      expect(await held.yearsFor('bob')).toEqual(['2024']);
    });

    it('names none for a subject it holds none for, rather than somebody else’s', async () => {
      const held = await holding(report());

      expect(await held.yearsFor('bob')).toEqual([]);
    });

    it('names them whichever case the subject is asked for in, GitLab resolving a username in any case', async () => {
      const held = await holding(report());

      expect(await held.yearsFor('ALICE')).toEqual(['2026']);
    });

    it('names a year once however many subjects have held that name', async () => {
      const held = await holding(report(), report({ subjectId: 'gid://gitlab/User/2' }));

      expect(await held.yearsFor('alice')).toEqual(['2026']);
    });
  });

  describe('what it says of a year’s report without reading it', () => {
    it('names the account’s spelling, when the report was gathered and every year held of the subject', async () => {
      const held = await holding(report({ username: 'Alice' }), report({ year: '2025' }));

      expect(await held.stampOf('ALICE', '2026')).toEqual({
        username: 'Alice',
        gatheredAt: GATHERED.gatheredAt,
        years: ['2026', '2025'],
      });
    });

    it('answers for the report gathered most recently under a released username, as finding one does', async () => {
      const later = { ...GATHERED, gatheredAt: '2027-06-01T00:00:00.000Z' };
      const held = await holding(report({ subjectId: 'gid://gitlab/User/2', provenance: later }), report());

      expect((await held.stampOf('alice', '2026'))?.gatheredAt).toBe(later.gatheredAt);
    });

    it.each([
      ['a subject it holds no report for', 'carol', '2026'],
      ['a year it holds none of', 'alice', '2025'],
    ])('says nothing of %s', async (_case, subject, year) => {
      expect(await (await holding(report())).stampOf(subject, year)).toBeUndefined();
    });

    it('says nothing of a year taken down', async () => {
      const held = await holding(report());

      await held.takeDown({ subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026' });

      expect(await held.stampOf('alice', '2026')).toBeUndefined();
    });
  });

  describe('the years it holds of an account', () => {
    it('names them newest first, under the name each was stored under, and none of another account’s', async () => {
      const held = await holding(
        report({ year: '2025', username: 'alice-before' }),
        report({ year: '2026' }),
        report({ subjectId: 'gid://gitlab/User/2', year: '2024' }),
      );

      expect(await held.addressesOf('gid://gitlab/User/1')).toEqual([
        { subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026' },
        { subjectId: 'gid://gitlab/User/1', username: 'alice-before', year: '2025' },
      ]);
      expect(await held.addressesOf('gid://gitlab/User/3')).toEqual([]);
    });
  });

  describe('a year taken down', () => {
    const NOW = 1_800_000_000_000;
    const aSet = (username: string, year = '2026') =>
      savedSet({ username, year }, 'issues', { publicIssues: [] }, NOW + 1);

    it('is gone with its run and its record sets, in any case, and nothing of another year or account goes with it', async () => {
      const held = await kept(
        run({ id: 'this-year', username: 'Alice' }),
        run({ id: 'last-year', year: '2025' }),
        run({ id: 'bobs', username: 'bob' }),
      );

      await held.save(report(), NO_PAGES);
      await held.save(report({ year: '2025' }), NO_PAGES);
      await held.save(report({ subjectId: 'gid://gitlab/User/2', username: 'bob' }), NO_PAGES);
      for (const saved of [aSet('alice'), aSet('alice', '2025'), aSet('bob')]) await held.saveSet(saved, NOW);

      expect(await held.takeDown({ subjectId: 'gid://gitlab/User/1', username: 'ALICE', year: '2026' })).toBe(true);
      expect(await held.find('alice', '2026')).toBeUndefined();
      expect(await held.list()).toEqual([
        { subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2025' },
        { subjectId: 'gid://gitlab/User/2', username: 'bob', year: '2026' },
      ]);
      expect((await held.runs()).map(({ id }) => id).sort()).toEqual(['bobs', 'last-year']);
      expect((await held.setsOf('alice', '2026', NOW)).size).toBe(0);
      expect((await held.setsOf('alice', '2025', NOW)).size).toBe(1);
      expect((await held.setsOf('bob', '2026', NOW)).size).toBe(1);
    });

    it('takes the report a renamed subject stored under their earlier name, and leaves that name’s runs to whoever holds it now', async () => {
      const held = await kept(run({ id: 'earlier-name', username: 'alice-before' }));

      await held.save(report({ username: 'alice-before' }), NO_PAGES);

      expect(await held.takeDown({ subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026' })).toBe(true);
      expect(await held.list()).toEqual([]);
      expect((await held.runs()).map(({ id }) => id)).toEqual(['earlier-name']);
    });

    it('leaves another account’s report under the same name', async () => {
      const held = await holding(report({ subjectId: 'gid://gitlab/User/2' }));

      expect(await held.takeDown({ subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026' })).toBe(false);
      expect((await held.find('alice', '2026'))?.subjectId).toBe('gid://gitlab/User/2');
    });

    it('takes the runs of a year it holds no report of, saying no report went', async () => {
      const held = await kept(run());

      expect(await held.takeDown({ subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026' })).toBe(false);
      expect(await held.runs()).toEqual([]);
    });
  });

  describe('the runs it forgets', () => {
    const CUTOFF = Date.parse('2027-02-01T00:00:00.000Z');

    it('are those that ended before the cutoff, and those never ended that started before it', async () => {
      const held = await kept(
        run({ id: 'ended-before', endedAt: '2027-01-31T23:59:59.999Z' }),
        run({ id: 'never-ended', startedAt: '2027-01-31T00:00:00.000Z' }),
        run({ id: 'ended-at', startedAt: '2027-01-31T00:00:00.000Z', endedAt: '2027-02-01T00:00:00.000Z' }),
        run({ id: 'started-at', startedAt: '2027-02-01T00:00:00.000Z' }),
      );

      await held.forgetRuns(CUTOFF);

      expect((await held.runs()).map(({ id }) => id).sort()).toEqual(['ended-at', 'started-at']);
    });
  });

  describe('the runs it holds', () => {
    it('holds one per run rather than one per write, however often a run is kept', async () => {
      const held = await kept(run(), run({ sets: 4 }), run({ id: 'another', sets: 1 }));

      expect(await held.runs()).toEqual([run({ sets: 4 }), run({ id: 'another', sets: 1 })]);
    });

    it('keeps which runs gathered a graph alone, and hands one back to be queued again as one', async () => {
      const held = await kept(run({ id: 'graphed', graph: true }), run({ id: 'first', username: 'bob' }));

      await held.interrupt(['graphed'], 2, 'shut down');
      await held.beat(['graphed'], 2);

      expect((await held.runs()).map(({ id, graph }) => [id, graph]).sort()).toEqual([['first', undefined], ['graphed', true]]); // biome-ignore format: one assertion a line
      expect(await held.claimInterrupted({ at: 3, staleBefore: 0, since: 1, why: 'gone quiet', holding: [] })).toEqual([
        expect.objectContaining({ id: 'graphed', graph: true }),
      ]);
    });

    it('keeps how a run ended, and says nothing of either for one still going', async () => {
      const ended = { endedAt: '2027-01-02T03:09:05.000Z', failure: 'The instance stopped answering' };
      const held = await kept(run(ended));
      const going = await kept(run());

      expect((await held.runs())[0]).toEqual(run(ended));
      expect((await going.runs())[0]?.endedAt).toBeUndefined();
      expect((await going.runs())[0]?.failure).toBeUndefined();
    });

    it('names them most recently started first, whatever shape the timestamp arrived in', async () => {
      const held = await kept(
        run({ id: 'earlier', startedAt: '2027-01-02T03:04:05.000Z' }),
        run({ id: 'later', startedAt: 'Fri, 31 Dec 2027 12:00:00 GMT' }),
      );

      expect((await held.runs()).map(({ id }) => id)).toEqual(['later', 'earlier']);
    });

    it('names as many as it is asked for, the most recently started', async () => {
      const held = await kept(
        run({ id: 'first', startedAt: '2027-01-01T00:00:00.000Z' }),
        run({ id: 'third', startedAt: '2027-01-03T00:00:00.000Z' }),
        run({ id: 'second', startedAt: '2027-01-02T00:00:00.000Z' }),
      );

      expect((await held.runs(2)).map(({ id }) => id)).toEqual(['third', 'second']);
    });

    it('refuses a started-at it could not have ordered them by, rather than keeping one', async () => {
      await expect(kept(run({ startedAt: 'last tuesday' }))).rejects.toThrow('not a timestamp');
    });
  });

  describe('the runs it hands back to be queued again', () => {
    const NOW = Date.parse('2027-01-02T03:09:05.000Z');
    const A_MINUTE = 60_000;
    const claimed = async (store: Store, holding: string[] = []) => {
      const claim = { at: NOW, staleBefore: NOW, since: NOW - 1440 * A_MINUTE, why: 'gone quiet', holding };

      return (await store.claimInterrupted(claim)).map(({ id }) => id).sort();
    };

    it('hands back once each run recorded as interrupted and each that stopped beating, ending the latter with why', async () => {
      const held = await kept(run({ id: 'shut' }), run({ id: 'quiet', username: 'bob' }), run({ id: 'alive', username: 'carol' })); // biome-ignore format: one store a line

      await held.beat(['quiet'], NOW - A_MINUTE);
      await held.beat(['alive'], NOW);
      await held.interrupt(['shut'], NOW - A_MINUTE, 'shut down');

      expect(await claimed(held)).toEqual(['quiet', 'shut']);
      expect(await claimed(held)).toEqual([]);
      expect(await held.runs()).toEqual(
        expect.arrayContaining([
          run({ id: 'shut', endedAt: new Date(NOW - A_MINUTE).toISOString(), failure: 'shut down' }),
          run({ id: 'quiet', username: 'bob', endedAt: new Date(NOW).toISOString(), failure: 'gone quiet' }),
        ]),
      );
    });

    it('hands each back saying why it stopped, the one it ended with why and the interrupted one with what it was', async () => {
      const held = await kept(run({ id: 'shut' }), run({ id: 'quiet', username: 'bob' }));

      await held.beat(['quiet'], NOW - A_MINUTE);
      await held.interrupt(['shut'], NOW - A_MINUTE, 'shut down');
      const claim = { at: NOW, staleBefore: NOW, since: NOW - 1440 * A_MINUTE, why: 'gone quiet', holding: [] };

      expect(await held.claimInterrupted(claim)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: 'shut', failure: 'shut down' }),
          expect.objectContaining({ id: 'quiet', failure: 'gone quiet' }),
        ]),
      );
    });

    it('leaves one it is holding, one never beaten, one last heard of over a day ago, and one a later run or report replaced', async () => {
      const held = await kept(
        run({ id: 'holding' }),
        run({ id: 'never', username: 'bob' }),
        run({ id: 'long-ago', username: 'carol' }),
        run({ id: 'replaced', username: 'dave' }),
        run({ id: 'later', username: 'Dave', startedAt: '2027-01-02T04:04:05.000Z' }),
        run({ id: 'reported', username: 'erin' }),
      );

      await held.save(report({ subjectId: 'gid://gitlab/User/5', username: 'Erin', provenance: { ...GATHERED, gatheredAt: '2027-01-02T03:05:00.000Z' } }), NO_PAGES); // biome-ignore format: one report a line
      await held.beat(['long-ago'], NOW - 1441 * A_MINUTE);
      await held.interrupt(['holding', 'replaced', 'reported'], NOW - A_MINUTE, 'shut down');

      expect(await claimed(held, ['holding'])).toEqual([]);
    });

    it('records nothing as interrupted that had already ended', async () => {
      const ended = run({ endedAt: '2027-01-02T03:05:05.000Z' });
      const held = await kept(ended);

      await held.interrupt([ended.id], NOW, 'shut down');

      expect(await claimed(held)).toEqual([]);
      expect(await held.runs()).toEqual([ended]);
    });
  });

  describe('the record sets it holds of a run that has not stored its report', () => {
    const NOW = 1_800_000_000_000;
    const saved = (set: string, records: unknown, until = NOW + 1, username = 'alice') =>
      savedSet({ username, year: '2026' }, set, records, until);

    it('saves each, finds them by subject and year in any case, and deletes them together', async () => {
      const held = await holding();

      await held.saveSet(saved('issues', { publicIssues: [] }), NOW);
      await held.saveSet(saved('groups', { groups: [] }), NOW);
      await held.saveSet(saved('issues', { publicIssues: [] }, NOW + 1, 'bob'), NOW);

      expect(await held.setsOf('ALICE', '2026', NOW)).toEqual(
        new Map<string, unknown>([
          ['issues', { publicIssues: [] }],
          ['groups', { groups: [] }],
        ]),
      );
      await held.dropSets('alice', '2026');
      expect(await held.setsOf('alice', '2026', NOW)).toEqual(new Map());
      expect((await held.setsOf('bob', '2026', NOW)).size).toBe(1);
    });

    it('lets go of one past when it was kept until', async () => {
      const held = await holding();

      await held.saveSet(saved('issues', { publicIssues: [] }), NOW);
      expect(await held.setsOf('alice', '2026', NOW + 1)).toEqual(new Map());
    });

    it('refuses a set carrying private work, naming where', () => {
      expect(() => saved('run_capabilities', { privateWork: true })).toThrow('run_capabilities.privateWork');
    });
  });

  describe('the sessions it holds', () => {
    const NOW = 1_800_000_000_000;
    const AN_HOUR = 3_600_000;
    const lasting = (ms: number, token = 'a-token') => ({ accessToken: token, expiresAt: NOW + ms });

    it('answers a reference with the authorisation it was opened with, until the lifetime issued', async () => {
      const held = await holding();
      const reference = await held.open(lasting(AN_HOUR));

      expect(await held.held(reference, NOW)).toEqual(lasting(AN_HOUR));
      expect(await held.held(reference, NOW + AN_HOUR - 1)).toEqual(lasting(AN_HOUR));
      expect(await held.held(reference, NOW + AN_HOUR)).toBeUndefined();
    });

    it('refers to it by something that says nothing of the token, and differs every time', async () => {
      const held = await holding();
      const one = await held.open(lasting(AN_HOUR));
      const other = await held.open(lasting(AN_HOUR));

      expect(one).not.toContain('a-token');
      expect(one).not.toBe(other);
      expect(one.length).toBeGreaterThanOrEqual(43);
    });

    it('answers a reference it never issued with nothing', async () => {
      const held = await holding();

      await held.open(lasting(AN_HOUR));
      expect(await held.held('anything-at-all', NOW)).toBeUndefined();
      expect(await held.end('anything-at-all')).toBeUndefined();
    });

    it('ends one, handing back what it held so the instance can be given it back, and ends it once', async () => {
      const held = await holding();
      const reference = await held.open(lasting(AN_HOUR));
      const kept = await held.open(lasting(AN_HOUR, 'another-token'));

      expect(await held.end(reference)).toEqual(lasting(AN_HOUR));
      expect(await held.held(reference, NOW)).toBeUndefined();
      expect(await held.end(reference)).toBeUndefined();
      expect(await held.held(kept, NOW)).toEqual(lasting(AN_HOUR, 'another-token'));
    });

    it('hands back nothing for one whose lifetime has passed, there being nothing left to give back', async () => {
      const held = await holding();
      const lapsed = await held.open(lasting(1));

      expect(await held.end(lapsed, NOW + 1)).toBeUndefined();
    });

    it('lets go of every one whose lifetime has passed when told to, asked for none, and of no other', async () => {
      const held = await holding();
      const lapsed = await held.open(lasting(1));
      const alsoLapsed = await held.open(lasting(2));
      const kept = await held.open(lasting(AN_HOUR));

      await held.lapse(NOW + 2);
      expect(await held.end(lapsed)).toBeUndefined();
      expect(await held.end(alsoLapsed)).toBeUndefined();
      expect(await held.held(kept, NOW + 2)).toEqual(lasting(AN_HOUR));
    });
  });

  describe('wiping it', () => {
    const NOW = 1_800_000_000_000;

    it('empties the reports, runs, record sets and sessions, counting what each held', async () => {
      const held = await kept(run(), run({ id: 'another' }));

      await held.save(report(), NO_PAGES);
      await held.saveSet(savedSet({ username: 'alice', year: '2026' }, 'issues', { publicIssues: [] }, NOW + 1), NOW);
      const reference = await held.open({ accessToken: 'a-token', expiresAt: NOW + 1 });

      expect(await held.wipe()).toEqual({ reports: 1, gathers: 2, runSets: 1, sessions: 1 });
      expect(await held.list()).toEqual([]);
      expect(await held.runs()).toEqual([]);
      expect(await held.setsOf('alice', '2026', NOW)).toEqual(new Map());
      expect(await held.held(reference, NOW)).toBeUndefined();
    });

    it('counts nothing in one already empty, and still answers afterwards', async () => {
      const held = await holding();

      expect(await held.wipe()).toEqual({ reports: 0, gathers: 0, runSets: 0, sessions: 0 });
      await held.save(report(), NO_PAGES);
      expect(await held.list()).toHaveLength(1);
    });
  });

  describe('whether it can be reached', () => {
    it('answers for one that is there, which is the whole of what a probe asks', async () => {
      await expect((await holding()).reachable()).resolves.toBeUndefined();
    });
  });
};
