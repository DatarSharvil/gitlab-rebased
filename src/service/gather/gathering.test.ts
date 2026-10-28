import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GitLabApiClient, type GitLabTransport, TimedOut } from '~/cli/client';
import { PUBLISHED_FILES } from '~/cli/published_data';
import { errorChain } from '~/cli/run/logger';
import { ApiRequestError, LimitTooLong } from '~/cli/run/request_failure';
import { everyRequest } from '~/cli/testing/failing';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '~/cli/testing/gitlab_double';
import { silentLogger } from '~/cli/testing/silent_logger';
import { WORLD } from '~/cli/testing/world';
import type { Told } from '~/shared/gatherEndings';
import { THE_INSTANCE } from '../testing/authorisationDouble';
import { aShelf } from '../testing/shelfDouble';
import {
  figuresIn,
  firstFigureMs,
  gatherInBrowser,
  gatheringIn,
  RAN_OUT,
  readingAs,
  reasonFor,
  seconds,
  setsIn,
  titleOf,
} from './gathering';
import type { Run, Shelf, Whose } from './shelf';

const AUTHORISED = { accessToken: 'an-access-token', expiresAt: Date.parse('2027-01-02T04:04:05.000Z') };

const WHOSE: Whose = {
  account: 42,
  username: WORLD.username,
  year: WORLD.year,
  instanceUrl: WORLD.instanceUrl,
};

const STEP_MS = 100;

const stepping = (): (() => number) => {
  let read = 0;

  return () => ++read * STEP_MS;
};

const REFUSED = new ApiRequestError('The instance would not answer for this authorisation', { status: 401 });

const refusing = (): GitLabTransport => everyRequest(() => Promise.reject(REFUSED));

const ran = async (through: GitLabTransport = gitlabDouble(NOTHING_FOREIGN_IS_READABLE)) => {
  const shelf = aShelf();
  const filling: Run[] = [];
  const told: Told[] = [];
  const run = await gatherInBrowser(WHOSE, through, shelf, (next) => filling.push(next), (said) => told.push(said), stepping()); // biome-ignore format: one run a line

  return { run, filling, shelf, told };
};

describe('a gather run in a browser', () => {
  beforeAll(() => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('reads the instance through the transport it is handed, and collects every published set', async () => {
    const { run } = await ran();

    expect(run.arrivals.map(({ name }) => name).sort()).toEqual([...PUBLISHED_FILES].sort());
    expect(run.failure).toBeUndefined();
  });

  it('reports each record set as it arrives, rather than the run once it is over', async () => {
    const { filling } = await ran();

    expect(filling.map(({ arrivals }) => arrivals.length)).toEqual([
      0,
      ...PUBLISHED_FILES.map((_file, index) => index + 1),
      PUBLISHED_FILES.length,
    ]);
  });

  it('records when each set arrived and how long the whole run took', async () => {
    const { run } = await ran();
    const afterMs = run.arrivals.map((arrival) => arrival.afterMs);

    expect(afterMs[0]).toBe(STEP_MS);
    expect(afterMs).toEqual([...afterMs].sort((first, second) => first - second));
    expect(run.endedMs).toBeGreaterThan(afterMs.at(-1) ?? 0);
  });

  it('records the first figure as the first set that is a count of something', async () => {
    const { run } = await ran();
    const counted = run.arrivals.filter((arrival) => figuresIn(arrival.records).length > 0);

    expect(firstFigureMs(run)).toBe(counted[0]?.afterMs);
    expect(firstFigureMs(run)).toBeGreaterThan(run.arrivals[0]?.afterMs ?? 0);
  });

  it('records no first figure at all for a run that got none', async () => {
    const { run } = await ran(refusing());

    expect(firstFigureMs(run)).toBeUndefined();
  });

  it('is on the shelf as it fills, so a reload finds what had arrived by then', async () => {
    const { run, shelf } = await ran();

    expect(await shelf.taken(WHOSE.account, WHOSE.year)).toEqual(run);
  });

  it('stops saying why as a class of failure, read through the wrappings it arrived in', async () => {
    const { run } = await ran(refusing());

    expect(run.failure).toBe('refused');
    expect(run.endedMs).toBe(STEP_MS);
  });

  it.each([
    ['whole', undefined, { state: 'gathered', seconds: expect.any(Number) }],
    ['stopped', refusing(), { state: 'stopped', reason: 'refused' }],
  ])('tells the service it started and how it ended, %s', async (_case, through, ending) => {
    const { told } = await ran(through);

    expect(told).toEqual([{ state: 'started' }, ending]);
  });

  it('has said why it stopped before the shelf gets the chance to refuse the record of it', async () => {
    const filling: Run[] = [];
    const refusedWrite = new Error('the browser would not keep it');
    let written = 0;
    const shelf: Shelf = {
      put: () => (written++ === 0 ? Promise.resolve() : Promise.reject(refusedWrite)),
      taken: () => Promise.resolve(undefined),
    };

    await expect(gatherInBrowser(WHOSE, refusing(), shelf, (next) => filling.push(next), () => undefined)).rejects.toThrow(refusedWrite); // biome-ignore format: one gather a line

    expect(filling.at(-1)?.failure).toBe('refused');
  });
});

describe('why a gather stopped', () => {
  const wrapped = (cause: unknown): Error =>
    new Error('Failed to process issues', { cause: new Error('Failed to fetch GQL after 5 attempts', { cause }) });

  it.each([
    ['a rate limit asking for too long a wait', new LimitTooLong(7_200_000, 3_600_000), 'rate limit'],
    ['a 429', wrapped(new ApiRequestError('429', { status: 429 })), 'rate limit'],
    ['GitLab timing out, whatever status it timed out with', new TimedOut('GitLab timed out', { cause: new ApiRequestError('503', { status: 503 }) }), 'timed out'], // biome-ignore format: one case a line
    ['a request nothing answered in time', wrapped(new DOMException('The operation timed out', 'TimeoutError')), 'timed out'], // biome-ignore format: one case a line
    ['a 5xx', wrapped(new ApiRequestError('502 Bad Gateway', { status: 502 })), 'instance failed'],
    ['a 4xx', wrapped(new ApiRequestError('404 Not Found', { status: 404 })), 'refused'],
    ['an instance nothing reached', wrapped(new TypeError('fetch failed')), 'unreachable'],
    ['anything else', new SyntaxError('Unexpected end of JSON input'), 'other'],
  ])('is %s, read through its wrappings', (_case, cause, expected) => {
    expect(reasonFor(cause)).toBe(expected);
  });
});

describe('the record sets a run shows', () => {
  it('is every set a whole report is made of, with no tallies before one has arrived', async () => {
    const { run } = await ran(refusing());

    expect(setsIn(run)).toEqual(PUBLISHED_FILES.map((name) => ({ name, tallies: undefined })));
  });

  it('holds the tallies of each set once the run has collected it', async () => {
    const { run } = await ran();
    const issues = setsIn(run).find(({ name }) => name === 'issues');

    expect(setsIn(run).every(({ tallies }) => tallies !== undefined)).toBe(true);
    expect(issues?.tallies?.map(({ label }) => label)).toContain('public issues');
  });
});

describe('an authorisation a gather reads with', () => {
  const answering = () =>
    vi.fn((_url: string, _init: RequestInit) =>
      Promise.resolve(
        new Response(JSON.stringify({ data: {} }), { status: 200, headers: { 'content-type': 'application/json' } }),
      ),
    );

  const going = (): AbortSignal => AbortSignal.timeout(GitLabApiClient.REQUEST_TIMEOUT_MS);

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is carried as a bearer token, however each route would take one', async () => {
    const instance = answering();
    vi.stubGlobal('fetch', instance);
    const reading = readingAs(THE_INSTANCE, AUTHORISED, () => AUTHORISED.expiresAt - 1);

    await reading.gql('query Me { currentUser { id } }', {}, going());
    await reading.rest(`${THE_INSTANCE.instanceUrl}/api/v4/user`, going(), 'private-token');

    expect(instance.mock.calls.map(([, init]) => new Headers(init.headers).get('authorization'))).toEqual([
      'Bearer an-access-token',
      'Bearer an-access-token',
    ]);
  });

  it('stops being read with from the moment it runs out, a run outliving it mid-flight', async () => {
    const instance = answering();
    vi.stubGlobal('fetch', instance);
    let read = 0;
    const onTheThirdRequest = (): number => (++read < 3 ? AUTHORISED.expiresAt - 1 : AUTHORISED.expiresAt);
    const reading = readingAs(THE_INSTANCE, AUTHORISED, onTheThirdRequest);

    await reading.rest(`${THE_INSTANCE.instanceUrl}/api/v4/user`, going(), 'bearer');
    await reading.gql('query Me { currentUser { id } }', {}, going());

    await expect(reading.rest(`${THE_INSTANCE.instanceUrl}/api/v4/user`, going(), 'bearer')).rejects.toThrow(RAN_OUT);
    await expect(reading.gql('query Me { currentUser { id } }', {}, going())).rejects.toThrow(RAN_OUT);
    expect(instance.mock.calls.length).toBe(2);
  });

  it('stops the run it is refusing, rather than being tried again until the attempts run out', async () => {
    const client = new GitLabApiClient(
      silentLogger(),
      readingAs(THE_INSTANCE, AUTHORISED, () => AUTHORISED.expiresAt),
    );

    const failure = await client
      .fetchRest(`${THE_INSTANCE.instanceUrl}/api/v4/user`)
      .catch((caught: unknown) => caught);

    expect(errorChain(failure)).toEqual(['Failed to fetch REST /user after 1 attempts', `  caused by: ${RAN_OUT}`]);
  });
});

describe('what a gather in the browser is drawn as', () => {
  const run = (arrived: number, ended: Pick<Run, 'endedMs' | 'failure'> = {}): Run => ({
    ...WHOSE,
    startedAt: 0,
    arrivals: PUBLISHED_FILES.slice(0, arrived).map((name) => ({ name, records: {}, afterMs: 0 })),
    ...ended,
  });

  it.each([
    ['nothing before a run', undefined, false, { kind: 'rest' }],
    ['the sets arrived, of every published one, while it goes', run(3), true, { kind: 'sets', done: 3, of: 9, held: false }], // biome-ignore format: one case a line
    ['whole once it ended with every set', run(9, { endedMs: 900 }), false, { kind: 'whole', of: 9 }],
    ['stopped once it ended on a failure', run(3, { endedMs: 300, failure: 'refused' }), false, { kind: 'stopped' }],
    ['nothing for one the shelf kept from a tab since closed', run(3), false, { kind: 'rest' }],
  ])('is %s', (_case, gathered, going, drawn) => {
    expect(gatheringIn(gathered, going)).toEqual(drawn);
  });
});

describe('what a record set shows on arrival', () => {
  it.each([
    ['both halves of a record family', { publicIssues: [{}, {}], privateIssues: [{}] }, [{ label: 'public issues', count: 2 }, { label: 'private issues', count: 1 }]], // biome-ignore format: one case a line
    ['each list of a set holding several', { users: [], groups: [{}, {}] }, [{ label: 'users', count: 0 }, { label: 'groups', count: 2 }]], // biome-ignore format: one case a line
    ['nothing for a set that is one record', { username: 'rebased-reviewer', bio: '' }, []],
    ['nothing for a set of flags', { epics: true, diffStats: false }, []],
    ['nothing at all for what is not a set', null, []],
  ])('is %s', (_case, records, expected) => {
    expect(figuresIn(records)).toEqual(expected);
  });

  it.each([
    ['issues', 'Issues'],
    ['assigned_merge_requests', 'Assigned merge requests'],
    ['run_capabilities', 'Run capabilities'],
  ])('is headed with %s read aloud', (name, expected) => {
    expect(titleOf(name)).toBe(expected);
  });

  it.each([
    [0, '0.0s'],
    [412, '0.4s'],
    [306_000, '306.0s'],
  ])('times %dms as %s', (ms, expected) => {
    expect(seconds(ms)).toBe(expected);
  });
});
