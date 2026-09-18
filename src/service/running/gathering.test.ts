import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GitLabTransport } from '~/cli/client';
import type { ETLConfig } from '~/cli/config';
import { PUBLISHED_FILES } from '~/cli/published_data';
import { ApiRequestError } from '~/cli/run/request_failure';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE, THE_SUBJECT_ID } from '~/cli/testing/gitlab_double';
import { WORLD } from '~/cli/testing/world';
import { EVERY_SET, gatherInBrowser } from '../gather/gathering';
import { reportIn } from '../gather/sending';
import type { Whose } from '../gather/shelf';
import { type GatherRun, openStore, type Store } from '../serving/store';
import { accountIn } from '../serving/viewing';
import { aShelf } from '../testing/shelfDouble';
import { storing } from '../testing/storeDouble';
import { gatherOnServer } from './gathering';

const OF: Omit<ETLConfig, 'token'> = {
  instanceUrl: WORLD.instanceUrl,
  username: WORLD.username,
  year: WORLD.year,
  publicOnly: false,
};

const YEAR = String(WORLD.year);

/** The same subject, gathered the other way: the world is one account's, and so is a report of it. */
const IN_A_BROWSER: Whose = {
  account: accountIn(THE_SUBJECT_ID) ?? 0,
  username: WORLD.username,
  year: WORLD.year,
  instanceUrl: WORLD.instanceUrl,
};

const AT = Date.parse('2027-01-02T03:04:05.000Z');

/** A step per reading, so every instant a run records is one the case chose. */
const STEP_MS = 100;

const stepping = (): (() => number) => {
  let read = 0;

  return () => AT + ++read * STEP_MS;
};

const REFUSED = new ApiRequestError('The instance would not answer this run', { status: 403 });

const refusing = (): GitLabTransport => ({
  gql: () => Promise.reject(REFUSED),
  rest: () => Promise.reject(REFUSED),
});

/** A store on a disk rather than in memory: a second connection needs a file to open. */
const onDisk = async (assert: (path: string) => Promise<void>): Promise<void> => {
  const directory = mkdtempSync(join(tmpdir(), 'rebased-gathered-'));

  try {
    await assert(join(directory, 'reports.db'));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

const opened: Store[] = [];

afterEach(() => {
  for (const store of opened.splice(0)) store.close();
});

/** The store, and every state of the run it was handed, which is what anything watching one reads. */
const watching = (): { store: Store; kept: GatherRun[] } => {
  const store = storing();
  const kept: GatherRun[] = [];

  opened.push(store);
  return {
    store: {
      ...store,
      keep: (run) => {
        kept.push(run);
        store.keep(run);
      },
    },
    kept,
  };
};

const ran = async (
  of: Omit<ETLConfig, 'token'> = OF,
  through: GitLabTransport = gitlabDouble(NOTHING_FOREIGN_IS_READABLE),
) => {
  const { store, kept } = watching();
  const { run, cost } = await gatherOnServer(of, through, store, stepping());

  return { run, cost, store, kept };
};

const inABrowser = async (through: GitLabTransport = gitlabDouble(NOTHING_FOREIGN_IS_READABLE)) =>
  gatherInBrowser(IN_A_BROWSER, through, aShelf(), () => undefined);

describe('a gather run on the server', () => {
  it('stores the report it collected, at the account the instance answered for and the year it was told', async () => {
    const { store } = await ran();
    const held = store.find(WORLD.username, YEAR);

    expect(held?.subjectId).toBe(THE_SUBJECT_ID);
    expect(Object.keys(held?.report as object).sort()).toEqual([...PUBLISHED_FILES].sort());
  });

  it('records what the run recorded about itself, the report carrying none of it', async () => {
    const { store, run } = await ran();

    expect(store.find(WORLD.username, YEAR)?.provenance).toEqual({
      instanceUrl: WORLD.instanceUrl,
      gatheredAt: run.endedAt,
      tokenOwner: 'subject',
    });
  });

  it('records a run that read the public half alone as one whose token was not the subject’s', async () => {
    const { store } = await ran({ ...OF, publicOnly: true });

    expect(store.find(WORLD.username, YEAR)?.provenance.tokenOwner).toBe('other');
  });

  it('keeps the run as each record set arrives, so what is watching it sees it fill', async () => {
    const { kept, run } = await ran();
    const arriving = PUBLISHED_FILES.map((_file, set) => set + 1);

    expect(kept.map(({ sets }) => sets)).toEqual([0, ...arriving, EVERY_SET]);
    expect(kept.every(({ id }) => id === run.id)).toBe(true);
    expect(kept.filter(({ endedAt }) => endedAt !== undefined)).toHaveLength(1);
  });

  it('is read by another connection while it is still going, not merely once it is over', async () => {
    await onDisk(async (path) => {
      const gathering = openStore(path);
      const watching = openStore(path);
      const seen: number[] = [];
      const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
      const reading = <T>(send: () => Promise<T>): Promise<T> => {
        seen.push(watching.runs()[0]?.sets ?? -1);
        return send();
      };

      try {
        await gatherOnServer(
          OF,
          { gql: (q, v, s) => reading(() => double.gql(q, v, s)), rest: (u, s, a) => reading(() => double.rest(u, s, a)) }, // prettier-ignore
          gathering,
          stepping(),
        );

        expect(Math.max(...seen)).toBeGreaterThan(0);
        expect(Math.max(...seen)).toBeLessThan(EVERY_SET);
        expect(watching.runs()[0]).toMatchObject({ sets: EVERY_SET });
      } finally {
        watching.close();
        gathering.close();
      }
    });
  });

  // Once at each end and never per set: a run records when it started and when it stopped being one.
  it('is recorded as over once its report is stored, and not before', async () => {
    const { run, cost, store } = await ran();

    expect([run.startedAt, run.endedAt]).toEqual([new Date(AT + STEP_MS).toISOString(), new Date(AT + 2 * STEP_MS).toISOString()]); // prettier-ignore
    expect(run.failure).toBeUndefined();
    expect(store.runs()).toEqual([run]);
    expect(cost?.totalRequests).toBeGreaterThan(0);
  });

  it('charges what it cost to the processors that spent it, this being a runtime with a context', async () => {
    const { cost } = await ran();

    expect(cost?.requests.map(({ processor }) => processor)).toContain('network_graph');
  });

  it('records a run that stopped as stopped, with the reason it stopped', async () => {
    const { run, store, cost } = await ran(OF, refusing());

    expect(run.failure).toBe(REFUSED.message);
    expect(run.endedAt).toBeDefined();
    expect(cost).toBeUndefined();
    expect(store.runs()).toEqual([run]);
  });

  it('stores no report for one that stopped, a page being better absent than a record set short', async () => {
    const { store } = await ran(OF, refusing());

    expect(store.find(WORLD.username, YEAR)).toBeUndefined();
  });
});

describe('what a server run says for itself while it runs', () => {
  beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('says nothing, the log it would say it in being read by nobody the run is about', async () => {
    await ran();

    for (const said of [console.log, console.info, console.warn, console.error]) {
      expect(vi.mocked(said).mock.calls).toEqual([]);
    }
  });

  it('is silence the logger keeps rather than a run with nothing to say', async () => {
    await inABrowser();

    expect(vi.mocked(console.info).mock.calls.length).toBeGreaterThan(0);
  });
});

describe('a server run and a browser run of one subject', () => {
  beforeAll(() => {
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('collect the same report, set for set and record for record', async () => {
    const { store } = await ran();
    const collected = reportIn(await inABrowser());

    expect(collected).toBeDefined();
    expect(store.find(WORLD.username, YEAR)?.report).toEqual(JSON.parse(JSON.stringify(collected)));
  });
});
