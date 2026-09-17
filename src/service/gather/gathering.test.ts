import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GitLabApiClient, type GitLabTransport } from '~/cli/client';
import { errorChain } from '~/cli/logger';
import { PUBLISHED_FILES } from '~/cli/published_data';
import { ApiRequestError } from '~/cli/request_failure';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '~/cli/testing/gitlab_double';
import { silentLogger } from '~/cli/testing/silent_logger';
import { WORLD } from '~/cli/testing/world';
import { THE_INSTANCE } from '../testing/authorisationDouble';
import { aShelf } from '../testing/shelfDouble';
import {
  EVERY_SET,
  figuresIn,
  firstFigureMs,
  gatherInBrowser,
  RAN_OUT,
  readingAs,
  seconds,
  stillToCome,
  titleOf,
} from './gathering';
import type { Run, Shelf, Whose } from './shelf';

/** A live authorisation, as the dance leaves one: the token, and when the instance stops answering for it. */
const AUTHORISED = { accessToken: 'an-access-token', expiresAt: Date.parse('2027-01-02T04:04:05.000Z') };

const WHOSE: Whose = {
  account: 42,
  username: WORLD.username,
  year: WORLD.year,
  instanceUrl: WORLD.instanceUrl,
};

/** A step per reading, so what a run records of its own length is a figure the case chose. */
const STEP_MS = 100;

const stepping = (): (() => number) => {
  let read = 0;

  return () => ++read * STEP_MS;
};

/** The instance answering for an authorisation it no longer will, which is a run that cannot go on. */
const REFUSED = new ApiRequestError('The instance would not answer for this authorisation', { status: 401 });

const refusing = (): GitLabTransport => ({
  gql: () => Promise.reject(REFUSED),
  rest: () => Promise.reject(REFUSED),
});

const ran = async (through: GitLabTransport = gitlabDouble(NOTHING_FOREIGN_IS_READABLE)) => {
  const shelf = aShelf();
  const filling: Run[] = [];
  const run = await gatherInBrowser(WHOSE, through, shelf, (next) => filling.push(next), stepping());

  return { run, filling, shelf };
};

describe('a gather run in a browser', () => {
  beforeAll(() => {
    // The pipeline narrates itself, and in a browser there is nowhere but the console to do it.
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

  // The whole of why it reports at all: a run is minutes, and a page that waited for the end would
  // show nothing for all of them.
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

  // The first two sets are the capability record and the reader's own details, and neither is a
  // count of anything: a page reporting the first arrival as its first figure reports a blank one.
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

  // Put down before the first request, because a browser that will not keep a gather says so now
  // rather than in five minutes, when saying it means telling somebody their run is gone.
  it('is on the shelf even having made no request the instance would answer', async () => {
    const { run, shelf } = await ran(refusing());

    expect(run.arrivals).toEqual([]);
    expect(await shelf.taken(WHOSE.account, WHOSE.year)).toEqual(run);
  });

  // The client wraps what it gave up on and the processor wraps that, so the message on top names
  // the step rather than the reason. What a person needs is the reason.
  it('stops saying what it started as, not the wrappings it arrived in', async () => {
    const { run } = await ran(refusing());

    expect(run.failure).toBe(REFUSED.message);
    expect(run.endedMs).toBe(STEP_MS);
  });

  // Two failures at once, and the second must not eat the first: a shelf that will not take the
  // record of why a run stopped would otherwise leave a page reporting a storage problem to
  // somebody whose authorisation ran out.
  it('has said why it stopped before the shelf gets the chance to refuse the record of it', async () => {
    const filling: Run[] = [];
    const refusedWrite = new Error('the browser would not keep it');
    // The first write is what says a browser will keep a gather at all, and this one does; it is
    // the write of how the run ended that it refuses.
    let written = 0;
    const shelf: Shelf = {
      put: () => (written++ === 0 ? Promise.resolve() : Promise.reject(refusedWrite)),
      taken: () => Promise.resolve(undefined),
    };

    await expect(gatherInBrowser(WHOSE, refusing(), shelf, (next) => filling.push(next))).rejects.toThrow(refusedWrite);

    expect(filling.at(-1)?.failure).toBe(REFUSED.message);
  });
});

describe('what a run has still to collect', () => {
  it('is every set a whole report is made of, before one has arrived', async () => {
    const { run } = await ran(refusing());

    expect(stillToCome(run)).toEqual(PUBLISHED_FILES);
    expect(EVERY_SET).toBe(PUBLISHED_FILES.length);
  });

  it('is nothing at all once the run has collected them', async () => {
    const { run } = await ran();

    expect(stillToCome(run)).toEqual([]);
  });
});

// The one credential in the service that is spent over minutes rather than in a single request.
// gitlab.com issues two hours, and a self-managed administrator can cut that to five minutes with
// nothing saying so in advance — which is inside the time a gather takes.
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

  // Read by the instance out of a bearer header alone: this is Doorkeeper's, and the route-by-route
  // choice the fork path's token allows would have it refused on every route the CLI asks the other
  // way — GraphQL being the first of them.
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

  // A gather takes minutes, so the moment the lifetime runs out falls mid-run. Sending anything
  // after it would ask the instance to answer 401 to a credential this already knows is spent.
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

  // A refusal the client reads as worth another go is one it sends again, backing off between
  // attempts until they run out — a run that cannot come good, spending a while finding that out.
  it('stops the run it is refusing, rather than being tried again until the attempts run out', async () => {
    const client = new GitLabApiClient(
      '',
      THE_INSTANCE.instanceUrl,
      silentLogger(),
      readingAs(THE_INSTANCE, AUTHORISED, () => AUTHORISED.expiresAt),
    );

    const failure = await client
      .fetchRest(`${THE_INSTANCE.instanceUrl}/api/v4/user`)
      .catch((caught: unknown) => caught);

    expect(errorChain(failure)).toEqual(['Failed to fetch REST /user after 1 attempts', `  caused by: ${RAN_OUT}`]);
  });
});

describe('what a record set shows on arrival', () => {
  it.each([
    ['both halves of a record family', { publicIssues: [{}, {}], privateIssues: [{}] }, [{ label: 'public issues', count: 2 }, { label: 'private issues', count: 1 }]], // prettier-ignore
    ['the slices of the graph', { epics: [], issues: [{}], mergeRequests: [{}, {}] }, [{ label: 'epics', count: 0 }, { label: 'issues', count: 1 }, { label: 'merge requests', count: 2 }]], // prettier-ignore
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
