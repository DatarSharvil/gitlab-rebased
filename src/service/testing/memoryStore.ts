import { sameUsername, usernameKey } from '~/shared/usernames';
import type { Authorisation } from '../authorising/authorisation';
import {
  addressedAt,
  anInstant,
  aReference,
  askedAt,
  byAddress,
  byGatheredAt,
  byStartedAt,
  byYearDescending,
  heldAt,
} from '../serving/holding';
import type { GatherRun, Pages, PagesOf, ReportAddress, SavedSet, Store, StoredReport } from '../serving/store';

export const NO_PAGES: Pages = { version: 'none', byPage: {} };

const asTheColumnHoldsIt = (report: unknown): unknown => JSON.parse(JSON.stringify(report));

export const aStore = (...reports: StoredReport[]): Store => {
  const held = new Map<string, StoredReport>();
  const paged = new Map<string, PagesOf & { readonly computed: Pages }>();
  const kept = new Map<string, GatherRun>();
  const sessions = new Map<string, Authorisation>();
  const beats = new Map<string, number>();
  const resumable = new Set<string>();
  const sets = new Map<string, SavedSet>();
  const setsAt = (subject: string, year: string) => `${usernameKey(subject)}/${year}/`;
  const lapseSets = (now: number): void => {
    for (const [key, { until }] of sets) if (until <= now) sets.delete(key);
  };

  const lapse = (now: number): void => {
    for (const [lapsed, { expiresAt }] of sessions) if (expiresAt <= now) sessions.delete(lapsed);
  };

  const asItStands = (stored: StoredReport): PagesOf => ({
    subjectId: stored.subjectId,
    year: stored.year,
    gatheredAt: stored.provenance.gatheredAt,
    ...(stored.graph && { graphAt: stored.graph.gatheredAt }),
  });
  const standsAt = (stored: StoredReport | undefined, { gatheredAt, graphAt }: PagesOf): boolean =>
    stored?.provenance.gatheredAt === anInstant(gatheredAt, 'reports') &&
    stored.graph?.gatheredAt === (graphAt && anInstant(graphAt, 'graphs'));
  const keepPages = (of: PagesOf, pages: Pages): void =>
    void paged.set(heldAt(of), { ...of, computed: asTheColumnHoldsIt(pages) as Pages });

  const put = ({ subjectId, username, year, provenance, report }: Omit<StoredReport, 'graph'>): void => {
    const stored: StoredReport = {
      subjectId,
      username,
      year,
      provenance: { ...provenance, gatheredAt: anInstant(provenance.gatheredAt, 'reports') },
      report: asTheColumnHoldsIt(report),
    };

    held.set(heldAt(stored), stored);
  };

  for (const report of reports) put(report);

  const newestAt = (subject: string, year: string): StoredReport | undefined =>
    [...held.values()].filter((stored) => addressedAt(stored) === askedAt(subject, year)).sort(byGatheredAt)[0];

  const yearsOf = (subject: string): string[] => {
    const years = [...held.values()]
      .filter((stored) => usernameKey(stored.username) === usernameKey(subject))
      .map(({ year }) => year);

    return [...new Set(years)].sort(byYearDescending);
  };

  return {
    write: async (stored, pages) => {
      put(stored);
      keepPages(asItStands(held.get(heldAt(stored)) as StoredReport), pages);
    },
    savePages: async (of, pages) => {
      if (!standsAt(held.get(heldAt(of)), of)) return false;
      keepPages(of, pages);
      return true;
    },
    pageOf: async (subject, year, asked) => {
      const newest = newestAt(subject, year);

      if (newest === undefined) return undefined;
      const { subjectId, username, provenance, graph } = newest;
      const kept = paged.get(heldAt(newest));
      const computed = kept && standsAt(newest, kept) ? kept.computed.byPage[asked] : undefined;
      const version = kept?.computed.version ?? '';

      return {
        subjectId,
        username,
        year,
        provenance,
        ...(graph && { graphAt: graph.gatheredAt }),
        page: computed === undefined ? undefined : { version, computed: asTheColumnHoldsIt(computed) },
      };
    },
    find: async (subject, year) => {
      const newest = newestAt(subject, year);

      return newest === undefined ? undefined : { ...newest, report: asTheColumnHoldsIt(newest.report) };
    },
    stampOf: async (subject, year) => {
      const newest = newestAt(subject, year);

      return newest === undefined
        ? undefined
        : {
            username: newest.username,
            gatheredAt: newest.provenance.gatheredAt,
            ...(newest.graph && { graphAt: newest.graph.gatheredAt }),
            years: yearsOf(subject),
          };
    },
    yearsFor: async (subject) => yearsOf(subject),
    list: async (): Promise<ReportAddress[]> =>
      [...held.values()].map(({ subjectId, username, year }) => ({ subjectId, username, year })).sort(byAddress),
    addressesOf: async (subjectId) =>
      [...held.values()]
        .filter((stored) => stored.subjectId === subjectId)
        .map(({ username, year }) => ({ subjectId, username, year }))
        .sort((one, other) => byYearDescending(one.year, other.year)),
    takeDown: async (address) => {
      const { username, year } = address;

      for (const key of sets.keys()) if (key.startsWith(setsAt(username, year))) sets.delete(key);
      for (const [id, run] of kept) if (sameUsername(run.username, username) && run.year === year) kept.delete(id);
      paged.delete(heldAt(address));
      return held.delete(heldAt(address));
    },
    saveGraph: async ({ subjectId, year, reportGatheredAt, gatheredAt, graph }, pages) => {
      const of = held.get(heldAt({ subjectId, year }));

      if (of?.provenance.gatheredAt !== anInstant(reportGatheredAt, 'reports')) return false;
      held.set(heldAt(of), { ...of, graph: { gatheredAt: anInstant(gatheredAt, 'graphs'), graph: asTheColumnHoldsIt(graph) } }); // biome-ignore format: one graph a line
      keepPages(asItStands(held.get(heldAt(of)) as StoredReport), pages);
      return true;
    },
    forgetRuns: async (endedBefore) => {
      const cutoff = new Date(endedBefore).toISOString();

      for (const [id, run] of kept) if ((run.endedAt ?? run.startedAt) < cutoff) kept.delete(id);
    },
    keep: async (run) => {
      const startedAt = anInstant(run.startedAt, 'runs');
      const before = kept.get(run.id);

      kept.set(run.id, { ...(before ?? { ...run, startedAt }), sets: run.sets, endedAt: run.endedAt, failure: run.failure }); // biome-ignore format: one row a line
    },
    runs: async (most) => [...kept.values()].sort(byStartedAt).slice(0, most),
    beat: async (runs, at) => {
      for (const id of runs) if (kept.has(id)) beats.set(id, at);
    },
    interrupt: async (runs, at, why) => {
      for (const run of runs.flatMap((id) => kept.get(id) ?? [])) {
        if (run.endedAt !== undefined) continue;
        kept.set(run.id, { ...run, endedAt: new Date(at).toISOString(), failure: why });
        beats.set(run.id, at);
        resumable.add(run.id);
      }
    },
    claimInterrupted: async ({ at, staleBefore, since, why, holding }) => {
      const runs = [...kept.values()];
      const later = (run: GatherRun, { username, year }: { username: string; year: string }, at: string) =>
        sameUsername(username, run.username) && year === run.year && at > run.startedAt;
      const replaced = (run: GatherRun) =>
        [...held.values()].some((stored) => later(run, stored, stored.provenance.gatheredAt)) ||
        runs.some((other) => other.graph === run.graph && later(run, other, other.startedAt));
      const claimed = runs.filter((run) => {
        const beaten = beats.get(run.id) ?? Number.NEGATIVE_INFINITY;
        const quiet = run.endedAt === undefined && beaten < staleBefore;

        return beaten > since && (resumable.has(run.id) || quiet) && !holding.includes(run.id) && !replaced(run);
      });

      for (const run of claimed) {
        resumable.delete(run.id);
        kept.set(run.id, { ...run, endedAt: run.endedAt ?? new Date(at).toISOString(), failure: run.failure ?? why });
      }
      return claimed.flatMap(({ id }) => kept.get(id) ?? []);
    },
    saveSet: async (saved, now = Date.now()) => {
      lapseSets(now);
      sets.set(setsAt(saved.username, saved.year) + saved.set, {
        ...saved,
        records: asTheColumnHoldsIt(saved.records),
      });
    },
    setsOf: async (subject, year, now = Date.now()) => {
      lapseSets(now);
      return new Map(
        [...sets]
          .filter(([key]) => key.startsWith(setsAt(subject, year)))
          .map(([, { set, records }]) => [set, records]),
      );
    },
    dropSets: async (subject, year) => {
      for (const key of sets.keys()) if (key.startsWith(setsAt(subject, year))) sets.delete(key);
    },
    open: async (authorisation) => {
      const reference = aReference();

      sessions.set(reference, { ...authorisation });
      return reference;
    },
    held: async (reference, now = Date.now()) => {
      const found = sessions.get(reference);

      return found !== undefined && now < found.expiresAt ? { ...found } : undefined;
    },
    end: async (reference, now = Date.now()) => {
      const found = sessions.get(reference);

      sessions.delete(reference);
      return found !== undefined && now < found.expiresAt ? found : undefined;
    },
    lapse: async (now = Date.now()) => lapse(now),
    reachable: async () => undefined,
    wipe: async () => {
      const wiped = { reports: held.size, gathers: kept.size, runSets: sets.size, sessions: sessions.size };

      for (const each of [held, paged, kept, sessions, beats, sets]) each.clear();
      resumable.clear();
      return wiped;
    },
    close: async () => undefined,
  };
};
