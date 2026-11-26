import { sameUsername, usernameKey } from '~/shared/usernames';
import type { GatheredYear } from '~/shared/years';
import type { Authorisation } from '../authorising/authorisation';
import { anInstant, aReference, BOARD_PAGE, boardPagesOf, heldAt, seasonOf } from '../serving/holding';
import type {
  BoardRow,
  BoardScore,
  Counted,
  GatherRun,
  Moment,
  Pages,
  PagesOf,
  RankedRow,
  ReportAddress,
  SavedSet,
  Season,
  Store,
  StoredReport,
} from '../serving/store';

export const EVERY_RUN = 1_000;

export const NO_PAGES: Pages = { version: 'none', byPage: {} };

const askedAt = (subject: string, year: string): string => `${usernameKey(subject)}\u0000${year}`;

const addressedAt = ({ username, year }: ReportAddress): string => askedAt(username, year);

const byGatheredAt = (one: StoredReport, other: StoredReport): number =>
  other.provenance.gatheredAt.localeCompare(one.provenance.gatheredAt);

const byAddress = (one: ReportAddress, other: ReportAddress): number =>
  addressedAt(one).localeCompare(addressedAt(other));

const byYearDescending = (one: string, other: string): number => other.localeCompare(one);

const byStartedAt = (one: GatherRun, other: GatherRun): number => other.startedAt.localeCompare(one.startedAt);

const byCodeUnits = (one: string, other: string): number => (one < other ? -1 : one > other ? 1 : 0);

const byRank = (one: BoardScore, other: BoardScore): number =>
  other.score - one.score || one.reachedAt - other.reachedAt || byCodeUnits(one.subjectId, other.subjectId);

const rankedOn = (board: readonly BoardScore[]): RankedRow[] => {
  const ordered = [...board].sort(byRank);

  return ordered.map(({ reachedAt: _, ...row }) => ({
    ...row,
    rank: ordered.findIndex(({ score }) => score === row.score) + 1,
  }));
};

const asTheColumnHoldsIt = (report: unknown): unknown => JSON.parse(JSON.stringify(report));

export const aStore = (...reports: StoredReport[]): Store => {
  const held = new Map<string, StoredReport>();
  const paged = new Map<string, PagesOf & { readonly computed: Pages }>();
  const kept = new Map<string, GatherRun>();
  const sessions = new Map<string, Authorisation>();
  const beats = new Map<string, number>();
  const resumable = new Set<string>();
  const sets = new Map<string, SavedSet>();
  const people = new Map<string, { subjectId: string; season: number; came: Set<Moment> }>();
  const totals = new Map<number, Season>();
  const NONE: Season = { signedIn: 0, started: 0, published: 0, takenDown: 0 };
  const counted = (season: number): Season => {
    const { signedIn, started, published, takenDown } = totals.get(season) ?? NONE;
    const of = [...people.values()].filter((person) => person.season === season);
    const having = (moment: Moment) => of.filter((person) => person.came.has(moment)).length;

    return {
      signedIn: signedIn + having('signed in'),
      started: started + having('started'),
      published: published + having('published'),
      takenDown,
    };
  };
  const board = new Map<string, BoardScore>();
  const visits = new Map<string, Counted['visits'][number]>();
  const daily = new Map<string, Counted['daily'][number]>();
  const tally = <Row extends { count: number }>(counts: Map<string, Row>, row: Omit<Row, 'count'>): void => {
    const key = JSON.stringify(Object.values(row));

    counts.set(key, { ...row, count: (counts.get(key)?.count ?? 0) + 1 } as Row);
  };
  const rowsOf = <Row>(counts: Map<string, Row>): Row[] =>
    [...counts].sort(([one], [other]) => one.localeCompare(other)).map(([, row]) => row);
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
  });
  const standsAt = (stored: StoredReport | undefined, { gatheredAt }: PagesOf): boolean =>
    stored?.provenance.gatheredAt === anInstant(gatheredAt, 'reports');
  const keepPages = (of: PagesOf, pages: Pages): void =>
    void paged.set(heldAt(of), { ...of, computed: asTheColumnHoldsIt(pages) as Pages });

  const put = ({ subjectId, username, year, provenance, report, revealed = true }: StoredReport): void => {
    const stored: StoredReport = {
      subjectId,
      username,
      year,
      provenance: { ...provenance, gatheredAt: anInstant(provenance.gatheredAt, 'reports') },
      report: asTheColumnHoldsIt(report),
      revealed: revealed || held.get(heldAt({ subjectId, year }))?.revealed === true,
    };

    held.set(heldAt(stored), stored);
  };

  for (const report of reports) put(report);

  const shown = (): StoredReport[] => [...held.values()].filter(({ revealed }) => revealed);

  const newestAt = (subject: string, year: string): StoredReport | undefined =>
    shown()
      .filter((stored) => addressedAt(stored) === askedAt(subject, year))
      .sort(byGatheredAt)[0];

  const newestOf = (subjectId: string): BoardRow['report'] => {
    const [newest] = shown()
      .filter((stored) => stored.subjectId === subjectId)
      .sort((one, other) => byYearDescending(one.year, other.year));

    return newest === undefined ? null : { username: newest.username, year: newest.year };
  };

  const yearsOf = (subject: string): GatheredYear[] => {
    const years = shown().filter((stored) => usernameKey(stored.username) === usernameKey(subject));

    return [...new Set(years.map(({ year }) => year))]
      .sort(byYearDescending)
      .map((year) => ({ year, gatheredAt: (newestAt(subject, year) as StoredReport).provenance.gatheredAt }));
  };

  let closed = false;
  const store: Store = {
    writeReport: async (stored, pages) => {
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
      const { subjectId, username, provenance } = newest;
      const kept = paged.get(heldAt(newest));
      const computed = kept && standsAt(newest, kept) ? kept.computed.byPage[asked] : undefined;
      const version = kept?.computed.version ?? '';

      return {
        subjectId,
        username,
        year,
        provenance,
        page: computed === undefined ? undefined : { version, computed: asTheColumnHoldsIt(computed) },
      };
    },
    find: async (subject, year) => {
      const newest = newestAt(subject, year);

      if (newest === undefined) return undefined;
      const { revealed: _, ...found } = newest;

      return { ...found, report: asTheColumnHoldsIt(newest.report) };
    },
    stampOf: async (subject, year) => {
      const newest = newestAt(subject, year);

      return newest === undefined
        ? undefined
        : {
            username: newest.username,
            gatheredAt: newest.provenance.gatheredAt,
            years: yearsOf(subject),
          };
    },
    yearsFor: async (subject) => yearsOf(subject),
    list: async (): Promise<ReportAddress[]> =>
      [...held.values()].map(({ subjectId, username, year }) => ({ subjectId, username, year })).sort(byAddress),
    addressesOf: async (subjectId) =>
      shown()
        .filter((stored) => stored.subjectId === subjectId)
        .map(({ username, year, provenance }) => ({ subjectId, username, year, gatheredAt: provenance.gatheredAt }))
        .sort((one, other) => byYearDescending(one.year, other.year)),
    reveal: async (address) => {
      const stored = held.get(heldAt(address));

      if (stored === undefined || stored.revealed) return false;
      held.set(heldAt(address), { ...stored, revealed: true });
      return true;
    },
    takeDown: async (address, at = Date.now()) => {
      const { subjectId, username, year } = address;

      for (const key of sets.keys()) if (key.startsWith(setsAt(username, year))) sets.delete(key);
      for (const [id, run] of kept) if (sameUsername(run.username, username) && run.year === year) kept.delete(id);
      for (const [key, visit] of visits) if (heldAt(visit) === heldAt(address)) visits.delete(key);
      paged.delete(heldAt(address));
      if (!held.delete(heldAt(address))) return false;
      for (const [key, person] of people) if (person.subjectId === subjectId) people.delete(key);
      const season = totals.get(seasonOf(at)) ?? NONE;

      totals.set(seasonOf(at), { ...season, takenDown: season.takenDown + 1 });
      return true;
    },
    forgetRuns: async (endedBefore) => {
      const cutoff = new Date(endedBefore).toISOString();

      for (const [id, run] of kept) if ((run.endedAt ?? run.startedAt) < cutoff) kept.delete(id);
    },
    keep: async (run) => {
      const startedAt = anInstant(run.startedAt, 'runs');
      const before = kept.get(run.id);

      kept.set(run.id, { ...(before ?? { ...run, startedAt }), sets: run.sets, endedAt: run.endedAt, failure: run.failure, askedBy: before?.askedBy ?? run.askedBy }); // biome-ignore format: one row a line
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
        runs.some((other) => later(run, other, other.startedAt));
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
    setsOf: async (subject, year, now) => {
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
    came: async (subjectId, moment, at) => {
      const season = seasonOf(at);
      const key = `${subjectId}\u0000${season}`;
      const person = people.get(key) ?? { subjectId, season, came: new Set<Moment>() };

      people.set(key, person);
      person.came.add(moment);
    },
    closeSeasons: async (endedBefore) => {
      const closed = new Set([...people.values()].map(({ season }) => season).filter((s) => s < seasonOf(endedBefore)));

      for (const season of closed) totals.set(season, counted(season));
      for (const [key, { season }] of people) if (closed.has(season)) people.delete(key);
    },
    season: async (season) => counted(season),
    publishers: async (season) =>
      [...people.values()]
        .filter((person) => person.season === season && person.came.has('published'))
        .flatMap(({ subjectId }) => [...held.values()].filter((stored) => stored.subjectId === subjectId))
        .sort(byGatheredAt)
        .filter((stored, at, all) => all.findIndex(({ subjectId }) => subjectId === stored.subjectId) === at)
        .map(({ username }) => usernameKey(username)),
    open: async (authorisation) => {
      const reference = aReference();

      sessions.set(reference, { ...authorisation });
      return reference;
    },
    held: async (reference, now) => {
      const found = sessions.get(reference);

      return found !== undefined && now < found.expiresAt ? { ...found } : undefined;
    },
    end: async (reference, now) => {
      const found = sessions.get(reference);

      sessions.delete(reference);
      return found !== undefined && now < found.expiresAt ? found : undefined;
    },
    lapse: async (now) => lapse(now),
    count: async ({ subject, year, day }, seen) => {
      if ('measure' in seen) return tally(daily, { day, ...seen });
      const newest = newestAt(subject, year);

      if (newest !== undefined) tally(visits, { subjectId: newest.subjectId, year, day, source: seen.source });
    },
    counted: async () => ({ visits: rowsOf(visits), daily: rowsOf(daily) }),
    bestOf: async (subjectId) => {
      const best = board.get(subjectId);

      return best && { ...best };
    },
    keepBest: async (best) => {
      if ((board.get(best.subjectId)?.score ?? Number.NEGATIVE_INFINITY) >= best.score) return false;
      board.set(best.subjectId, { ...best });
      return true;
    },
    boardPage: async ({ page, search }) => {
      const found = rankedOn([...board.values()]).filter(({ username }) =>
        usernameKey(username).includes(usernameKey(search)),
      );
      const pages = boardPagesOf(found.length);
      const at = Math.min(page, pages);

      const rows = found
        .slice((at - 1) * BOARD_PAGE, at * BOARD_PAGE)
        .map((row) => ({ ...row, report: newestOf(row.subjectId) }));

      return { rows, page: at, pages };
    },
    boardPlaceOf: async (subjectId) => {
      const ranked = rankedOn([...board.values()]);
      const position = ranked.findIndex((row) => row.subjectId === subjectId);

      if (position === -1) return undefined;
      const { rank, score } = ranked[position];

      return { rank, score, page: boardPagesOf(position + 1) };
    },
    reachable: async () => undefined,
    wipe: async () => {
      const wiped = { reports: held.size, gathers: kept.size, runSets: sets.size, sessions: sessions.size };

      for (const each of [held, paged, kept, sessions, beats, sets, visits]) each.clear();
      resumable.clear();
      return wiped;
    },
    close: async () => {
      closed = true;
    },
  };

  return Object.fromEntries(
    Object.entries(store).map(([name, call]: [string, (...args: unknown[]) => Promise<unknown>]) => [
      name,
      (...args: unknown[]) =>
        closed ? Promise.reject(new Error(`The store was asked to ${name} once closed`)) : call(...args),
    ]),
  ) as unknown as Store;
};
