import { usernameKey } from '~/shared/usernames';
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
import type { GatherRun, ReportAddress, Store, StoredReport } from '../serving/store';

/** The report column is text, so a row holds what survives a round trip through one and no reference. */
const asTheColumnHoldsIt = (report: unknown): unknown => JSON.parse(JSON.stringify(report));

/** Somewhere to put a report that is not a Postgres; it folds and orders by what `openStore` does. */
export const aStore = (...reports: StoredReport[]): Store => {
  const held = new Map<string, StoredReport>();
  const kept = new Map<string, GatherRun>();
  const sessions = new Map<string, Authorisation>();

  const lapse = (now: number): void => {
    for (const [lapsed, { expiresAt }] of sessions) if (expiresAt <= now) sessions.delete(lapsed);
  };

  const put = ({ subjectId, username, year, provenance, report }: StoredReport): void => {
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

  return {
    save: (stored) => Promise.resolve(put(stored)),
    find: async (subject, year) => {
      const [newest] = [...held.values()]
        .filter((stored) => addressedAt(stored) === askedAt(subject, year))
        .sort(byGatheredAt);

      return newest === undefined ? undefined : { ...newest, report: asTheColumnHoldsIt(newest.report) };
    },
    yearsFor: async (subject) => {
      const years = [...held.values()]
        .filter((stored) => usernameKey(stored.username) === usernameKey(subject))
        .map(({ year }) => year);

      return [...new Set(years)].sort(byYearDescending);
    },
    list: async (): Promise<ReportAddress[]> =>
      [...held.values()].map(({ subjectId, username, year }) => ({ subjectId, username, year })).sort(byAddress),
    keep: async (run) => {
      const startedAt = anInstant(run.startedAt, 'runs');
      const before = kept.get(run.id);

      // As the upsert does: a run that got further says so, and says nothing new about where it started.
      kept.set(run.id, { ...(before ?? { ...run, startedAt }), sets: run.sets, endedAt: run.endedAt, failure: run.failure }); // biome-ignore format: one row a line
    },
    runs: async () => [...kept.values()].sort(byStartedAt),
    open: async (authorisation, now = Date.now()) => {
      const reference = aReference();

      lapse(now);
      sessions.set(reference, { ...authorisation });
      return reference;
    },
    held: async (reference, now = Date.now()) => {
      lapse(now);
      const found = sessions.get(reference);

      return found !== undefined && now < found.expiresAt ? { ...found } : undefined;
    },
    end: async (reference, now = Date.now()) => {
      lapse(now);
      const found = sessions.get(reference);

      sessions.delete(reference);
      return found;
    },
    reachable: async () => undefined,
    close: async () => undefined,
  };
};
