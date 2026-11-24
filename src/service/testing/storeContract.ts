import { describe, expect, it } from 'vitest';
import type { PublicReport } from '../serving/publicReport';
import type { BoardPage, BoardScore, Claim, GatherRun, Pages, SavedSet, Store, StoredReport } from '../serving/store';
import { EVERY_RUN, NO_PAGES } from './memoryStore';
import { GATHERED } from './storeDouble';

type Holding = (...reports: StoredReport<PublicReport>[]) => Promise<Store>;

export const report = (over: Partial<StoredReport> = {}): StoredReport<PublicReport> =>
  ({
    subjectId: 'gid://gitlab/User/1',
    username: 'alice',
    year: '2026',
    provenance: GATHERED,
    report: { user_info: { username: 'alice' } },
    ...over,
  }) as StoredReport<PublicReport>;

const aSet = (until: number, over: Partial<SavedSet> = {}): SavedSet => ({
  username: 'alice',
  year: '2026',
  set: 'issues',
  records: { publicIssues: [] },
  until,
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

const ALICE = 'gid://gitlab/User/1';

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
  });

  describe('the page data it holds beside a report', () => {
    const LATER = '2027-01-02T04:04:05.000Z';
    const PAGES: Pages = { version: 'v1', byPage: { '': { story: [1] }, code: { ci: [2] } } };
    const AGAIN: Pages = { version: 'v2', byPage: { '': { story: [3] } } };
    const ITS_STAMP = { subjectId: 'gid://gitlab/User/1', year: '2026', gatheredAt: GATHERED.gatheredAt };
    const pageOf = async (store: Store, page: string) => (await store.pageOf('ALICE', '2026', page))?.page;

    it('finds one page’s data with the report it was computed from, and the version that computed it', async () => {
      const held = await holding();

      await held.writeReport(report(), PAGES);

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

      await held.writeReport(report(), PAGES);

      expect(await held.pageOf(subject, year, 'code')).toBeUndefined();
    });

    it('finds the report and no data of a page it was stored without', async () => {
      const held = await holding(report());

      expect(await held.pageOf('alice', '2026', 'code')).toEqual(expect.objectContaining({ year: '2026', page: undefined })); // biome-ignore format: one assertion a line
    });

    it('lets go of every page’s data when the report is stored again, the new one bringing its own', async () => {
      const held = await holding();

      await held.writeReport(report(), PAGES);
      await held.writeReport(report({ provenance: { ...GATHERED, gatheredAt: LATER } }), AGAIN);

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
  });

  describe('a report its subject has not asked for', () => {
    const UNASKED = report({ revealed: false });
    const ITS_YEAR = { subjectId: ALICE, year: '2026' };

    it('answers no read, nor counts among the years of a report that does', async () => {
      const held = await holding(UNASKED, report({ year: '2025' }));

      expect(await held.find('alice', '2026')).toBeUndefined();
      expect(await held.pageOf('alice', '2026', '')).toBeUndefined();
      expect(await held.stampOf('alice', '2026')).toBeUndefined();
      const only2025 = [{ year: '2025', gatheredAt: GATHERED.gatheredAt }];

      expect((await held.stampOf('alice', '2025'))?.years).toEqual(only2025);
      expect(await held.yearsFor('alice')).toEqual(only2025);
      expect(await held.addressesOf(ALICE)).toEqual([{ subjectId: ALICE, username: 'alice', ...only2025[0] }]);
    });

    it('is revealed once, by its account and year, and answers as any other from then on', async () => {
      const held = await holding(UNASKED);

      expect(await held.reveal(ITS_YEAR)).toBe(true);
      expect((await held.find('alice', '2026'))?.report).toEqual(UNASKED.report);
      expect(await held.yearsFor('alice')).toEqual([{ year: '2026', gatheredAt: GATHERED.gatheredAt }]);
      expect(await held.reveal(ITS_YEAR)).toBe(false);
    });

    it.each([
      ['another account', { subjectId: 'gid://gitlab/User/2', year: '2026' }],
      ['another year', { subjectId: ALICE, year: '2025' }],
    ])('is not revealed by %s', async (_case, address) => {
      const held = await holding(UNASKED);

      expect(await held.reveal(address)).toBe(false);
      expect(await held.find('alice', '2026')).toBeUndefined();
    });

    it('is revealed by a report of the same year its subject asked for', async () => {
      const held = await holding(UNASKED, report());

      expect(await held.find('alice', '2026')).toBeDefined();
    });

    it('counts no visit to its year', async () => {
      const held = await holding(UNASKED);

      await held.count({ subject: 'alice', year: '2026', day: '2027-01-02' }, { source: 'none' });

      expect((await held.counted()).visits).toEqual([]);
    });

    it('leaves a revealed year revealed when it is gathered again without being asked for', async () => {
      const held = await holding(report(), UNASKED);

      expect(await held.find('alice', '2026')).toBeDefined();
      expect(await held.reveal(ITS_YEAR)).toBe(false);
    });
  });

  describe('the years it holds of a subject', () => {
    const yearsOf = async (store: Store, subject: string) => (await store.yearsFor(subject)).map(({ year }) => year);

    it('names them newest first', async () => {
      const held = await holding(
        report({ year: '2025' }),
        report({ year: '2026' }),
        report({ subjectId: 'gid://gitlab/User/2', username: 'bob', year: '2024' }),
      );

      expect(await yearsOf(held, 'alice')).toEqual(['2026', '2025']);
      expect(await yearsOf(held, 'bob')).toEqual(['2024']);
    });

    it('names none for a subject it holds none for, rather than somebody else’s', async () => {
      const held = await holding(report());

      expect(await held.yearsFor('bob')).toEqual([]);
    });

    it('names them whichever case the subject is asked for in, GitLab resolving a username in any case', async () => {
      const held = await holding(report());

      expect(await yearsOf(held, 'ALICE')).toEqual(['2026']);
    });

    it('names a year once however many subjects have held that name, as gathered most recently', async () => {
      const later = { ...GATHERED, gatheredAt: '2027-06-01T00:00:00.000Z' };
      const held = await holding(report(), report({ subjectId: 'gid://gitlab/User/2', provenance: later }));

      expect(await held.yearsFor('alice')).toEqual([{ year: '2026', gatheredAt: later.gatheredAt }]);
    });

    it('names each with when its report was gathered', async () => {
      const midYear = { ...GATHERED, gatheredAt: '2026-09-01T14:00:00.000Z' };
      const held = await holding(report({ provenance: midYear }), report({ year: '2025' }));

      expect(await held.yearsFor('alice')).toEqual([
        { year: '2026', gatheredAt: midYear.gatheredAt },
        { year: '2025', gatheredAt: GATHERED.gatheredAt },
      ]);
    });
  });

  describe('what it says of a year’s report without reading it', () => {
    it('names the account’s spelling, when the report was gathered and every year held of the subject', async () => {
      const midYear = { ...GATHERED, gatheredAt: '2025-09-01T14:00:00.000Z' };
      const held = await holding(report({ username: 'Alice' }), report({ year: '2025', provenance: midYear }));

      expect(await held.stampOf('ALICE', '2026')).toEqual({
        username: 'Alice',
        gatheredAt: GATHERED.gatheredAt,
        years: [
          { year: '2026', gatheredAt: GATHERED.gatheredAt },
          { year: '2025', gatheredAt: midYear.gatheredAt },
        ],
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
      const midYear = { ...GATHERED, gatheredAt: '2026-09-01T14:00:00.000Z' };
      const held = await holding(
        report({ year: '2025', username: 'alice-before' }),
        report({ year: '2026', provenance: midYear }),
        report({ subjectId: 'gid://gitlab/User/2', year: '2024' }),
      );

      expect(await held.addressesOf('gid://gitlab/User/1')).toEqual([
        { subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026', gatheredAt: midYear.gatheredAt },
        { subjectId: 'gid://gitlab/User/1', username: 'alice-before', year: '2025', gatheredAt: GATHERED.gatheredAt },
      ]);
      expect(await held.addressesOf('gid://gitlab/User/3')).toEqual([]);
    });
  });

  describe('a year taken down', () => {
    const NOW = 1_800_000_000_000;

    it('is gone with its run and its record sets, in any case, and nothing of another year or account goes with it', async () => {
      const held = await kept(
        run({ id: 'this-year', username: 'Alice' }),
        run({ id: 'last-year', year: '2025' }),
        run({ id: 'bobs', username: 'bob' }),
      );

      await held.writeReport(report(), NO_PAGES);
      await held.writeReport(report({ year: '2025' }), NO_PAGES);
      await held.writeReport(report({ subjectId: 'gid://gitlab/User/2', username: 'bob' }), NO_PAGES);
      for (const saved of [{}, { year: '2025' }, { username: 'bob' }]) await held.saveSet(aSet(NOW + 1, saved), NOW);

      expect(await held.takeDown({ subjectId: 'gid://gitlab/User/1', username: 'ALICE', year: '2026' })).toBe(true);
      expect(await held.find('alice', '2026')).toBeUndefined();
      expect(await held.list()).toEqual([
        { subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2025' },
        { subjectId: 'gid://gitlab/User/2', username: 'bob', year: '2026' },
      ]);
      expect((await held.runs(EVERY_RUN)).map(({ id }) => id).sort()).toEqual(['bobs', 'last-year']);
      expect((await held.setsOf('alice', '2026', NOW)).size).toBe(0);
      expect((await held.setsOf('alice', '2025', NOW)).size).toBe(1);
      expect((await held.setsOf('bob', '2026', NOW)).size).toBe(1);
    });

    it('takes the report a renamed subject stored under their earlier name, and leaves that name’s runs to whoever holds it now', async () => {
      const held = await kept(run({ id: 'earlier-name', username: 'alice-before' }));

      await held.writeReport(report({ username: 'alice-before' }), NO_PAGES);

      expect(await held.takeDown({ subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026' })).toBe(true);
      expect(await held.list()).toEqual([]);
      expect((await held.runs(EVERY_RUN)).map(({ id }) => id)).toEqual(['earlier-name']);
    });

    it('leaves another account’s report under the same name', async () => {
      const held = await holding(report({ subjectId: 'gid://gitlab/User/2' }));

      expect(await held.takeDown({ subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026' })).toBe(false);
      expect((await held.find('alice', '2026'))?.subjectId).toBe('gid://gitlab/User/2');
    });

    it('takes the runs of a year it holds no report of, saying no report went', async () => {
      const held = await kept(run());

      expect(await held.takeDown({ subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026' })).toBe(false);
      expect(await held.runs(EVERY_RUN)).toEqual([]);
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

      expect((await held.runs(EVERY_RUN)).map(({ id }) => id).sort()).toEqual(['ended-at', 'started-at']);
    });
  });

  describe('the runs it holds', () => {
    it('holds one per run rather than one per write, however often a run is kept', async () => {
      const held = await kept(run(), run({ sets: 4 }), run({ id: 'another', sets: 1 }));

      expect(await held.runs(EVERY_RUN)).toEqual([run({ sets: 4 }), run({ id: 'another', sets: 1 })]);
    });

    it('keeps how a run ended, and says nothing of either for one still going', async () => {
      const ended = { endedAt: '2027-01-02T03:09:05.000Z', failure: 'stopped answering' as const };
      const held = await kept(run(ended));
      const going = await kept(run());

      expect((await held.runs(EVERY_RUN))[0]).toEqual(run(ended));
      expect((await going.runs(EVERY_RUN))[0]?.endedAt).toBeUndefined();
      expect((await going.runs(EVERY_RUN))[0]?.failure).toBeUndefined();
    });

    it('names them most recently started first, whatever shape the timestamp arrived in', async () => {
      const held = await kept(
        run({ id: 'earlier', startedAt: '2027-01-02T03:04:05.000Z' }),
        run({ id: 'later', startedAt: 'Fri, 31 Dec 2027 12:00:00 GMT' }),
      );

      expect((await held.runs(EVERY_RUN)).map(({ id }) => id)).toEqual(['later', 'earlier']);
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

    it('keeps the subject who asked for a run nobody had, however the run is kept after', async () => {
      const held = await kept(run(), run({ askedBy: ALICE }), run({ sets: 2 }));

      expect((await held.runs(EVERY_RUN))[0]?.askedBy).toBe(ALICE);
    });
  });

  describe('the runs it hands back to be queued again', () => {
    const NOW = Date.parse('2027-01-02T03:09:05.000Z');
    const A_MINUTE = 60_000;
    const aClaim = (holding: string[] = []): Claim => ({
      at: NOW,
      staleBefore: NOW,
      since: NOW - 1440 * A_MINUTE,
      why: 'stopped answering',
      holding,
    });
    const claimed = async (store: Store, holding?: string[]) =>
      (await store.claimInterrupted(aClaim(holding))).map(({ id }) => id).sort();

    it('hands back once each run recorded as interrupted and each that stopped beating, ending the latter with why', async () => {
      const held = await kept(run({ id: 'shut' }), run({ id: 'quiet', username: 'bob' }), run({ id: 'alive', username: 'carol' })); // biome-ignore format: one store a line

      await held.beat(['quiet'], NOW - A_MINUTE);
      await held.beat(['alive'], NOW);
      await held.interrupt(['shut'], NOW - A_MINUTE, 'shut down');

      expect(await claimed(held)).toEqual(['quiet', 'shut']);
      expect(await claimed(held)).toEqual([]);
      expect(await held.runs(EVERY_RUN)).toEqual(
        expect.arrayContaining([
          run({ id: 'shut', endedAt: new Date(NOW - A_MINUTE).toISOString(), failure: 'shut down' }),
          run({ id: 'quiet', username: 'bob', endedAt: new Date(NOW).toISOString(), failure: 'stopped answering' }),
        ]),
      );
    });

    it('hands each back saying why it stopped, the one it ended with why and the interrupted one with what it was', async () => {
      const held = await kept(run({ id: 'shut' }), run({ id: 'quiet', username: 'bob' }));

      await held.beat(['quiet'], NOW - A_MINUTE);
      await held.interrupt(['shut'], NOW - A_MINUTE, 'shut down');

      expect(await held.claimInterrupted(aClaim())).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: 'shut', failure: 'shut down' }),
          expect.objectContaining({ id: 'quiet', failure: 'stopped answering' }),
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

      await held.writeReport(report({ subjectId: 'gid://gitlab/User/5', username: 'Erin', provenance: { ...GATHERED, gatheredAt: '2027-01-02T03:05:00.000Z' } }), NO_PAGES); // biome-ignore format: one report a line
      await held.beat(['long-ago'], NOW - 1441 * A_MINUTE);
      await held.interrupt(['holding', 'replaced', 'reported'], NOW - A_MINUTE, 'shut down');

      expect(await claimed(held, ['holding'])).toEqual([]);
    });

    it('hands each back with who asked for it, and nobody for an operator’s', async () => {
      const held = await kept(run({ id: 'asked', askedBy: ALICE }), run({ id: 'operators', username: 'bob' }));

      await held.interrupt(['asked', 'operators'], NOW - A_MINUTE, 'shut down');

      expect(Object.fromEntries((await held.claimInterrupted(aClaim())).map((one) => [one.id, one.askedBy]))).toEqual({
        asked: ALICE,
        operators: undefined,
      });
    });

    it('records nothing as interrupted that had already ended', async () => {
      const ended = run({ endedAt: '2027-01-02T03:05:05.000Z' });
      const held = await kept(ended);

      await held.interrupt([ended.id], NOW, 'shut down');

      expect(await claimed(held)).toEqual([]);
      expect(await held.runs(EVERY_RUN)).toEqual([ended]);
    });
  });

  describe('the record sets it holds of a run that has not stored its report', () => {
    const NOW = 1_800_000_000_000;

    it('saves each, finds them by subject and year in any case, and deletes them together', async () => {
      const held = await holding();

      await held.saveSet(aSet(NOW + 1), NOW);
      await held.saveSet(aSet(NOW + 1, { set: 'groups', records: { groups: [] } }), NOW);
      await held.saveSet(aSet(NOW + 1, { username: 'bob' }), NOW);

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

      await held.saveSet(aSet(NOW + 1), NOW);
      expect(await held.setsOf('alice', '2026', NOW + 1)).toEqual(new Map());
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
      expect(await held.end('anything-at-all', NOW)).toBeUndefined();
    });

    it('ends one, handing back what it held so the instance can be given it back, and ends it once', async () => {
      const held = await holding();
      const reference = await held.open(lasting(AN_HOUR));
      const kept = await held.open(lasting(AN_HOUR, 'another-token'));

      expect(await held.end(reference, NOW)).toEqual(lasting(AN_HOUR));
      expect(await held.held(reference, NOW)).toBeUndefined();
      expect(await held.end(reference, NOW)).toBeUndefined();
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
      expect(await held.end(lapsed, NOW)).toBeUndefined();
      expect(await held.end(alsoLapsed, NOW)).toBeUndefined();
      expect(await held.held(kept, NOW + 2)).toEqual(lasting(AN_HOUR));
    });
  });

  describe('the people it counts in a season', () => {
    const DECEMBER = Date.parse('2026-12-01T00:00:00.000Z');
    const JANUARY = Date.parse('2027-01-31T23:59:59.999Z');
    const FEBRUARY = Date.parse('2027-02-01T00:00:00.000Z');

    it('counts each moment once a person, from February to the end of January', async () => {
      const held = await holding();

      await held.came(ALICE, 'signed in', DECEMBER);
      await held.came(ALICE, 'signed in', JANUARY);
      await held.came(ALICE, 'started', JANUARY);
      await held.came('gid://gitlab/User/2', 'signed in', JANUARY);
      await held.came(ALICE, 'signed in', FEBRUARY);

      expect(await held.season(2026)).toEqual({ signedIn: 2, started: 1, published: 0, takenDown: 0 });
      expect(await held.season(2027)).toEqual({ signedIn: 1, started: 0, published: 0, takenDown: 0 });
    });

    it('forgets a person who takes a year down, counting each year taken and nothing for a year it held none of', async () => {
      const held = await holding(report(), report({ year: '2025' }));

      await held.came(ALICE, 'published', DECEMBER);
      await held.came('gid://gitlab/User/2', 'published', DECEMBER);
      for (const year of ['2026', '2025', '2024']) await held.takeDown({ ...report(), year }, JANUARY);

      expect(await held.season(2026)).toEqual({ signedIn: 0, started: 0, published: 1, takenDown: 2 });
    });

    it('names who published in a season once each, by their newest report’s username, and nobody whose report it lacks', async () => {
      const RENAMED = { ...GATHERED, gatheredAt: '2027-02-01T00:00:00.000Z' };
      const CAROL = 'gid://gitlab/User/3';
      const held = await holding(
        report(),
        report({ year: '2025', username: 'Alice2', provenance: RENAMED }),
        report({ subjectId: CAROL, username: 'carol' }),
      );

      await held.came(ALICE, 'published', DECEMBER);
      await held.came('gid://gitlab/User/2', 'published', DECEMBER);
      await held.came(CAROL, 'signed in', DECEMBER);

      expect(await held.publishers(2026)).toEqual(['alice2']);
    });

    it('folds the people of a season ended before it is told into its totals, keeping the count and not who', async () => {
      const held = await holding();

      await held.came(ALICE, 'signed in', DECEMBER);
      await held.came(ALICE, 'started', DECEMBER);
      await held.came(ALICE, 'signed in', FEBRUARY);
      for (const endedBefore of [FEBRUARY - 1, FEBRUARY]) {
        await held.closeSeasons(endedBefore);
        await held.came(ALICE, 'signed in', JANUARY);
      }
      await held.came(ALICE, 'signed in', FEBRUARY);

      expect(await held.season(2026)).toEqual({ signedIn: 2, started: 1, published: 0, takenDown: 0 });
      expect(await held.season(2027)).toEqual({ signedIn: 1, started: 0, published: 0, takenDown: 0 });
    });
  });

  describe('what it counts of a page', () => {
    const ON = { subject: 'ALICE', year: '2026', day: '2027-01-02' };

    it('counts a visit by day and source under the account the page is of, one at a time however many arrive at once, and none to a page it holds no report of', async () => {
      const held = await holding(report());

      await Promise.all(Array.from({ length: 20 }, () => held.count(ON, { source: 'linkedin' })));
      await held.count({ ...ON, day: '2027-01-03' }, { source: 'linkedin' });
      await held.count(ON, { source: 'none' });
      await held.count({ ...ON, subject: 'bob' }, { source: 'none' });

      expect((await held.counted()).visits).toEqual([
        { subjectId: 'gid://gitlab/User/1', year: '2026', day: '2027-01-02', source: 'linkedin', count: 20 },
        { subjectId: 'gid://gitlab/User/1', year: '2026', day: '2027-01-02', source: 'none', count: 1 },
        { subjectId: 'gid://gitlab/User/1', year: '2026', day: '2027-01-03', source: 'linkedin', count: 1 },
      ]);
    });

    it('counts what is not a visit by day alone, naming no page, and keeps it through a wipe that lets go of every visit', async () => {
      const held = await holding(report());

      await held.count(ON, { measure: 'unfurl', class: 'slack' });
      await held.count(ON, { measure: 'unfurl', class: 'slack' });
      await held.count(ON, { measure: 'own_visit', class: '' });
      await held.count(ON, { source: 'none' });
      await held.wipe();

      expect(await held.counted()).toEqual({
        visits: [],
        daily: [
          { day: '2027-01-02', measure: 'own_visit', class: '', count: 1 },
          { day: '2027-01-02', measure: 'unfurl', class: 'slack', count: 2 },
        ],
      });
    });

    it('keeps a year’s visits when it is gathered again, and lets go of them when it is taken down', async () => {
      const held = await holding(report(), report({ year: '2025' }));

      await held.count(ON, { source: 'none' });
      await held.count({ ...ON, year: '2025' }, { source: 'none' });
      await held.writeReport(report({ provenance: { ...GATHERED, gatheredAt: '2027-02-01T00:00:00.000Z' } }), NO_PAGES); // biome-ignore format: one report a line
      expect((await held.counted()).visits).toHaveLength(2);

      await held.takeDown({ subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026' });
      expect((await held.counted()).visits).toEqual([expect.objectContaining({ year: '2025' })]);
    });
  });

  describe('the Bug run board', () => {
    const BEST: BoardScore = {
      subjectId: ALICE,
      username: 'alice',
      score: 120,
      reachedAt: 1_800_000_000_000,
      archetype: 'engine',
    };

    it('holds nothing for an account that never played', async () => {
      expect(await (await holding()).bestOf(ALICE)).toBeUndefined();
    });

    it('keeps an account’s first score as its best', async () => {
      const held = await holding();

      expect(await held.keepBest(BEST)).toBe(true);
      expect(await held.bestOf(ALICE)).toEqual(BEST);
    });

    it('replaces the best with a higher score, under the username, time and archetype it came with', async () => {
      const held = await holding();
      const higher = { ...BEST, username: 'Alice-renamed', score: 121, reachedAt: BEST.reachedAt + 1, archetype: null };

      await held.keepBest(BEST);

      expect(await held.keepBest(higher)).toBe(true);
      expect(await held.bestOf(ALICE)).toEqual(higher);
    });

    it.each([
      ['a lower', 119],
      ['an equal', 120],
    ])('leaves the best as it was for %s score', async (_case, score) => {
      const held = await holding();

      await held.keepBest(BEST);

      expect(await held.keepBest({ ...BEST, username: 'another', score, reachedAt: BEST.reachedAt + 1 })).toBe(false);
      expect(await held.bestOf(ALICE)).toEqual(BEST);
    });

    it('holds one best for each account', async () => {
      const held = await holding();
      const bob = { ...BEST, subjectId: 'gid://gitlab/User/2', username: 'bob', score: 5 };

      await held.keepBest(BEST);
      await held.keepBest(bob);

      expect(await held.bestOf(ALICE)).toEqual(BEST);
      expect(await held.bestOf(bob.subjectId)).toEqual(bob);
    });

    it('keeps every best through a wipe', async () => {
      const held = await holding();

      await held.keepBest(BEST);
      await held.wipe();

      expect(await held.bestOf(ALICE)).toEqual(BEST);
    });

    const player = (n: number, score: number, at = n): BoardScore => ({
      subjectId: `gid://gitlab/User/${n}`,
      username: `player_${n}`,
      score,
      reachedAt: BEST.reachedAt + at,
      archetype: null,
    });

    const holdingBoard = async (
      reports: StoredReport<PublicReport>[],
      bests: readonly BoardScore[],
    ): Promise<Store> => {
      const held = await holding(...reports);

      for (const best of bests) await held.keepBest(best);
      return held;
    };

    const boardOf = async (...bests: BoardScore[]): Promise<Store> => holdingBoard([], bests);

    const ranksOf = ({ rows }: BoardPage) => rows.map(({ rank, username }) => [rank, username]);

    it('reads an empty board as one page of no rows', async () => {
      expect(await (await holding()).boardPage({ page: 1, search: '' })).toEqual({ rows: [], page: 1, pages: 1 });
    });

    it('reads a row as its rank, username, score and archetype, and no report for an account holding none', async () => {
      const read = await (await boardOf(BEST)).boardPage({ page: 1, search: '' });

      expect(read.rows).toEqual([
        { rank: 1, subjectId: ALICE, username: 'alice', score: 120, archetype: 'engine', report: null },
      ]);
    });

    it('reads beside each row its account’s newest revealed report, under the username it was gathered as', async () => {
      const held = await holdingBoard(
        [
          report({ year: '2024', username: 'alice-then' }),
          report({ year: '2025', username: 'alice-then' }),
          report({ year: '2026', revealed: false }),
          report({ subjectId: 'gid://gitlab/User/2', username: 'bob', year: '2026', revealed: false }),
        ],
        [BEST, player(2, 5)],
      );

      expect((await held.boardPage({ page: 1, search: '' })).rows.map(({ report }) => report)).toEqual([
        { username: 'alice-then', year: '2025' },
        null,
      ]);
    });

    it('reads no report beside a row once its account’s only year is taken down', async () => {
      const held = await holdingBoard([report()], [BEST]);

      await held.takeDown({ subjectId: ALICE, username: 'alice', year: '2026' });

      expect((await held.boardPage({ page: 1, search: 'ali' })).rows[0]?.report).toBeNull();
    });

    it('shares a rank between equal scores, the earlier first, and skips the ranks they took', async () => {
      const held = await boardOf(player(1, 10), player(2, 30, 9), player(3, 30, 4), player(4, 50));

      expect(ranksOf(await held.boardPage({ page: 1, search: '' }))).toEqual([
        [1, 'player_4'],
        [2, 'player_3'],
        [2, 'player_2'],
        [4, 'player_1'],
      ]);
    });

    it('reads twenty rows a page, counting the pages', async () => {
      const held = await boardOf(...Array.from({ length: 41 }, (_, n) => player(n + 1, 1000 - n)));
      const second = await held.boardPage({ page: 2, search: '' });

      expect(second.pages).toBe(3);
      expect(second.page).toBe(2);
      expect(ranksOf(second)).toEqual(Array.from({ length: 20 }, (_, n) => [n + 21, `player_${n + 21}`]));
      expect(ranksOf(await held.boardPage({ page: 3, search: '' }))).toEqual([[41, 'player_41']]);
    });

    it('reads the last page for a page past it', async () => {
      const held = await boardOf(...Array.from({ length: 21 }, (_, n) => player(n + 1, 1000 - n)));
      const past = await held.boardPage({ page: 9, search: '' });

      expect(past.page).toBe(2);
      expect(ranksOf(past)).toEqual([[21, 'player_21']]);
    });

    it('finds a username by any part of it, ignoring case, at its rank on the whole board', async () => {
      const held = await boardOf(player(1, 50), { ...player(2, 40), username: 'Den_Meister' }, player(3, 30), {
        ...player(4, 20),
        username: 'golden',
      });

      expect(ranksOf(await held.boardPage({ page: 1, search: 'dEn' }))).toEqual([
        [2, 'Den_Meister'],
        [4, 'golden'],
      ]);
    });

    it('reads an underscore and a percent sign in a search as themselves', async () => {
      const held = await boardOf({ ...player(1, 50), username: 'ab' }, { ...player(2, 40), username: 'a_b' });

      expect(ranksOf(await held.boardPage({ page: 1, search: '_' }))).toEqual([[2, 'a_b']]);
      expect((await held.boardPage({ page: 1, search: '%' })).rows).toEqual([]);
    });

    it('pages a search the same way, and reads one that finds nobody as one page of no rows', async () => {
      const held = await boardOf(
        ...Array.from({ length: 30 }, (_, n) => player(n + 1, 1000 - n)),
        ...Array.from({ length: 22 }, (_, n) => ({ ...player(n + 31, 500 - n), username: `other_${n + 31}` })),
      );
      const second = await held.boardPage({ page: 2, search: 'OTHER' });

      expect(second.pages).toBe(2);
      expect(ranksOf(second)).toEqual([
        [51, 'other_51'],
        [52, 'other_52'],
      ]);
      expect(await held.boardPage({ page: 3, search: 'nobody' })).toEqual({ rows: [], page: 1, pages: 1 });
    });

    it('places no account that is not on the board', async () => {
      expect(await (await boardOf(player(2, 10))).boardPlaceOf(ALICE)).toBeUndefined();
    });

    it('places an account at its rank and score, on the page of the whole board holding its row', async () => {
      const held = await boardOf(...Array.from({ length: 45 }, (_, n) => player(n + 1, 1000 - n)));

      expect(await held.boardPlaceOf('gid://gitlab/User/1')).toEqual({ rank: 1, score: 1000, page: 1 });
      expect(await held.boardPlaceOf('gid://gitlab/User/20')).toEqual({ rank: 20, score: 981, page: 1 });
      expect(await held.boardPlaceOf('gid://gitlab/User/41')).toEqual({ rank: 41, score: 960, page: 3 });
    });

    it('places an equal score at the rank it shares, on the page its row falls on', async () => {
      const held = await boardOf(
        ...Array.from({ length: 18 }, (_, n) => player(n + 1, 1000 - n)),
        player(19, 500, 30),
        player(20, 500, 21),
        player(21, 500, 22),
      );

      expect(await held.boardPlaceOf('gid://gitlab/User/20')).toEqual({ rank: 19, score: 500, page: 1 });
      expect(await held.boardPlaceOf('gid://gitlab/User/21')).toEqual({ rank: 19, score: 500, page: 1 });
      expect(await held.boardPlaceOf('gid://gitlab/User/19')).toEqual({ rank: 19, score: 500, page: 2 });
    });
  });

  describe('wiping it', () => {
    const NOW = 1_800_000_000_000;

    it('empties the reports, runs, record sets and sessions, counting what each held', async () => {
      const held = await kept(run(), run({ id: 'another' }));

      await held.writeReport(report(), NO_PAGES);
      await held.saveSet(aSet(NOW + 1), NOW);
      const reference = await held.open({ accessToken: 'a-token', expiresAt: NOW + 1 });

      expect(await held.wipe()).toEqual({ reports: 1, gathers: 2, runSets: 1, sessions: 1 });
      expect(await held.list()).toEqual([]);
      expect(await held.runs(EVERY_RUN)).toEqual([]);
      expect(await held.setsOf('alice', '2026', NOW)).toEqual(new Map());
      expect(await held.held(reference, NOW)).toBeUndefined();
    });

    it('counts nothing in one already empty, and still answers afterwards', async () => {
      const held = await holding();

      expect(await held.wipe()).toEqual({ reports: 0, gathers: 0, runSets: 0, sessions: 0 });
      await held.writeReport(report(), NO_PAGES);
      expect(await held.list()).toHaveLength(1);
    });
  });

  describe('whether it can be reached', () => {
    it('answers for one that is there, which is the whole of what a probe asks', async () => {
      await expect((await holding()).reachable()).resolves.toBeUndefined();
    });
  });
};
