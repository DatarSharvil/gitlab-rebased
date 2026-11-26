import { beforeEach, describe, expect, it } from 'vitest';
import { CORPUS_YEAR, publicCorpus } from '~/cli/published_data_double';
import { rng } from '~/shared/seededRandom';
import {
  BUILD_TAG,
  createWorld,
  type Held,
  type Log,
  MOST_STEPS,
  packLog,
  pressDrop,
  pressJump,
  replay,
  STEP,
  stepWorld,
  TUNING,
} from '~/web/sideQuest/bugRun/world';
import { publicReport } from '../serving/publicReport';
import { aRationing } from '../serving/rationing';
import { reportsIn } from '../serving/reports';
import type { Store } from '../serving/store';
import { SESSION } from '../session/jar';
import { A_USER, anInstance, THE_INSTANCE } from '../testing/authorisationDouble';
import { aStore } from '../testing/memoryStore';
import { writtenLines } from '../testing/stdout';
import { GATHERED } from '../testing/storeDouble';
import { A_ROUND } from '../writing/admitting';
import { keepARound, type Scoring } from './scoring';

const NOW = Date.parse('2027-01-02T03:04:05.000Z');

const AN_HOUR_MS = 3_600_000;

const A_MINUTE_MS = 60_000;

const YOURS = `gid://gitlab/User/${A_USER.id}`;

const YEAR = String(CORPUS_YEAR);

const runningRight = (seed: number): Log => {
  const world = createWorld(seed);

  while (!world.ended) stepWorld(world, STEP, { left: false, right: true, jump: false });
  return world.log;
};

const roundsScoring = (): { seed: number; log: Log; score: number }[] => {
  const rounds: { seed: number; log: Log; score: number }[] = [];

  for (let seed = 0; rounds.length < 2; seed++) {
    const log = runningRight(seed);
    const { score } = replay(seed, log);

    if (score > 0 && rounds.every((round) => round.score !== score)) rounds.push({ seed, log, score });
  }
  return rounds.sort((one, other) => one.score - other.score);
};

const [LOWER, HIGHER] = roundsScoring();

const sent = (round: { seed: number; log: Log }, over: Record<string, unknown> = {}) => ({
  seed: round.seed,
  build: BUILD_TAG,
  log: packLog(round.log),
  ...over,
});

const busyFor = (minutes: number): Log => {
  const world = createWorld(1, { ...TUNING, bugsAtStart: 0, bugCap: 0, dotMax: 0 });
  const choose = rng(1);
  const held: Held = { left: false, right: false, jump: false };
  let steerFor = 0;
  let jumpFor = 0;

  while (world.steps < minutes * 60 * 120) {
    if (steerFor-- <= 0) {
      const way = choose();
      held.left = way < 0.35;
      held.right = way > 0.65;
      steerFor = 20 + Math.floor(choose() * 80);
    }
    if (!held.jump && choose() < 1 / 30) {
      pressJump(world);
      jumpFor = choose() < 1 / 3 ? 0 : 1 + Math.floor(choose() * 90);
    }
    held.jump = jumpFor-- > 0;
    if (choose() < 1 / 60) pressDrop(world);
    stepWorld(world, STEP, held);
  }
  return world.log;
};

const scoring = (store: Store = aStore(), clock: () => number = () => NOW) => {
  const reports = reportsIn(store);
  const deps: Scoring = {
    application: THE_INSTANCE,
    sessions: store,
    store,
    reports,
    send: anInstance().send,
    now: NOW,
    rationing: aRationing(clock),
  };
  const aSession = async (): Promise<string> =>
    `${SESSION}=${await store.open({ accessToken: 'an-access-token', expiresAt: NOW + AN_HOUR_MS })}`;

  return { store, reports, deps, aSession };
};

const posting = (body: unknown, cookie?: string, headers: Record<string, string> = {}): Request => {
  const text = JSON.stringify(body);

  return new Request('https://rebased.example.com/bug-run/scores', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'content-length': String(new TextEncoder().encode(text).length),
      ...(cookie && { cookie }),
      ...headers,
    },
    body: text,
  });
};

const rawPost = (body: string, cookie: string): Request =>
  new Request('https://rebased.example.com/bug-run/scores', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'content-length': String(body.length), cookie },
    body,
  });

let written: Record<string, unknown>[] = [];

beforeEach(() => {
  written = writtenLines();
});

describe('a round a signed-in viewer sends', () => {
  it('is played back, and its score kept as their best under their account and username, saying so', async () => {
    const { store, deps, aSession } = scoring();
    const answer = await keepARound(posting(sent(LOWER), await aSession()), deps);

    expect(answer.status).toBe(200);
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(await answer.json()).toEqual({ kept: true });
    expect(await store.bestOf(YOURS)).toEqual({
      subjectId: YOURS,
      username: A_USER.username,
      score: LOWER.score,
      reachedAt: NOW,
      archetype: null,
    });
  });

  it('replaces the best with a higher score, saying so', async () => {
    const { store, deps, aSession } = scoring();
    const session = await aSession();

    await keepARound(posting(sent(LOWER), session), deps);
    const answer = await keepARound(posting(sent(HIGHER), session), deps);

    expect(await answer.json()).toEqual({ kept: true });
    expect((await store.bestOf(YOURS))?.score).toBe(HIGHER.score);
  });

  it('leaves a higher best as it was, saying the round was not kept', async () => {
    const { store, deps, aSession } = scoring();
    const session = await aSession();

    await keepARound(posting(sent(HIGHER), session), deps);
    const answer = await keepARound(posting(sent(LOWER), session), deps);

    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ kept: false });
    expect((await store.bestOf(YOURS))?.score).toBe(HIGHER.score);
  });

  it('keeps nothing for a round that scored nothing, saying so', async () => {
    const { store, deps, aSession } = scoring();
    const nothing = { seed: 0, log: [] };
    const answer = await keepARound(posting(sent(nothing), await aSession()), deps);

    expect(replay(nothing.seed, nothing.log).score).toBe(0);
    expect(await answer.json()).toEqual({ kept: false });
    expect(await store.bestOf(YOURS)).toBeUndefined();
  });

  it('takes no score from the body, refusing one that claims a score', async () => {
    const { store, deps, aSession } = scoring();
    const claiming = posting(sent(LOWER, { score: 1_000_000 }), await aSession());

    expect((await keepARound(claiming, deps)).status).toBe(400);
    expect(await store.bestOf(YOURS)).toBeUndefined();
  });

  it('logs the score kept and never whose it is', async () => {
    const { deps, aSession } = scoring();

    await keepARound(posting(sent(LOWER), await aSession()), deps);

    expect(written).toEqual([
      expect.objectContaining({ severity: 'INFO', message: 'Bug run best kept', score: LOWER.score }),
    ]);
    expect(JSON.stringify(written)).not.toContain(A_USER.username);
    expect(JSON.stringify(written)).not.toContain(YOURS);
  });
});

describe('the emblem kept with a best', () => {
  const yours = { ...publicCorpus, user_info: { ...publicCorpus.user_info, id: YOURS, username: A_USER.username } };
  const artisan = publicReport(yours, 'an artisan’s year');
  const reviewer = publicReport(
    {
      ...yours,
      authored_merge_requests: { publicMergeRequests: [], privateMergeRequests: [] },
      contributions: {
        publicContributions: (yours.contributions?.publicContributions ?? []).filter(({ action }) =>
          ['approved', 'commented'].includes(action),
        ),
        privateContributions: [],
      },
    },
    'a guardian’s year',
  );
  const linesWithheld = { ...artisan, run_capabilities: { ...artisan.run_capabilities, diffStats: false } };
  const later = { ...GATHERED, gatheredAt: '2027-03-01T00:00:00.000Z' };

  const emblemAfter = async (...saved: Parameters<ReturnType<typeof reportsIn>['save']>[]) => {
    const { store, reports, deps, aSession } = scoring();

    for (const each of saved) await reports.save(...each);
    await keepARound(posting(sent(LOWER), await aSession()), deps);
    return (await store.bestOf(YOURS))?.archetype;
  };

  it('is the archetype of the newest year the account has revealed, whenever another was gathered', async () => {
    const emblem = await emblemAfter([reviewer, YEAR, GATHERED], [linesWithheld, String(CORPUS_YEAR - 1), later]);

    expect(emblem).toBe('guardian');
  });

  it('is none without a report', async () => {
    expect(await emblemAfter()).toBeNull();
  });

  it('is none when the only report is one its subject has not asked for', async () => {
    expect(await emblemAfter([artisan, YEAR, GATHERED, 'unrevealed'])).toBeNull();
  });

  it('is none from a year another account holds under the username', async () => {
    const theirs = { ...artisan, user_info: { ...artisan.user_info, id: 'gid://gitlab/User/7' } };

    expect(await emblemAfter([linesWithheld, YEAR, GATHERED], [theirs, YEAR, later])).toBeNull();
  });

  it('is worked out again on a new best', async () => {
    const { store, reports, deps, aSession } = scoring();
    const session = await aSession();

    await keepARound(posting(sent(LOWER), session), deps);
    await reports.save(reviewer, YEAR, GATHERED);
    await keepARound(posting(sent(HIGHER), session), deps);

    expect((await store.bestOf(YOURS))?.archetype).toBe('guardian');
  });
});

describe('the body of a round', () => {
  it('holds ten minutes of a player changing keys ten times a second', () => {
    const log = busyFor(10);
    const body = JSON.stringify(sent({ seed: 1, log }));

    expect(log.length).toBeGreaterThan(10 * 60 * 10);
    expect(new TextEncoder().encode(body).length).toBeLessThanOrEqual(A_ROUND.limit);
  });
});

describe('a round refused', () => {
  const refusedWith = async (answer: Response) => ({ status: answer.status, body: await answer.json() });

  it('answers 401 to nobody signed in, and keeps nothing', async () => {
    const { store, deps } = scoring();
    const answer = await refusedWith(await keepARound(posting(sent(LOWER)), deps));

    expect(answer).toEqual({ status: 401, body: { refused: expect.any(String) } });
    expect(await store.bestOf(YOURS)).toBeUndefined();
  });

  it.each([
    ['sent as another type', { 'content-type': 'text/plain' }, 415],
    ['declaring no length', { 'content-length': '' }, 411],
    ['declaring more than a round is', { 'content-length': String(A_ROUND.limit + 1) }, 413],
  ])('answers a body %s without reading it', async (_case, headers, status) => {
    const { store, deps, aSession } = scoring();
    const answer = await keepARound(posting(sent(LOWER), await aSession(), headers), deps);

    expect(await refusedWith(answer)).toEqual({ status, body: { refused: expect.any(String) } });
    expect(await store.bestOf(YOURS)).toBeUndefined();
  });

  const REFUSED = { status: 400, body: { refused: expect.any(String) } };

  it.each([
    ['that is not JSON', '{"seed":'],
    ['without a log', { seed: 1, build: BUILD_TAG }],
    ['with a seed that is not a whole number', { seed: 1.5, build: BUILD_TAG, log: '' }],
    ['with a log written out as changes rather than packed', { seed: 1, build: BUILD_TAG, log: [[0, 2]] }],
    ['with a step that is not a whole number', { seed: 1, build: BUILD_TAG, log: '1.5C' }],
    ['with bits beyond the five a step has', { seed: 1, build: BUILD_TAG, log: '0g' }],
    ['with two changes in one step', { seed: 1, build: BUILD_TAG, log: '5C0A' }],
    ['with a field more', { seed: 1, build: BUILD_TAG, log: '', tuning: {} }],
    ['from another build', { seed: LOWER.seed, build: 'another-build', log: LOWER.log }],
  ])('answers a body %s with a refusal alone', async (_case, body) => {
    const { store, deps, aSession } = scoring();
    const request = typeof body === 'string' ? rawPost(body, await aSession()) : posting(body, await aSession());

    expect(await refusedWith(await keepARound(request, deps))).toEqual(REFUSED);
    expect(await store.bestOf(YOURS)).toBeUndefined();
  });

  it('refuses a log past an hour of steps alike, before playing it back', async () => {
    const { deps, aSession } = scoring();
    const answer = await keepARound(posting(sent({ seed: 1, log: [[MOST_STEPS, 0]] }), await aSession()), deps);

    expect(await refusedWith(answer)).toEqual(REFUSED);
    expect(written).toEqual([expect.objectContaining({ message: 'Bug run round refused', reason: 'too long' })]);
  });

  it('refuses a log going on past where its round ended, giving the same refusal as any other', async () => {
    const { store, deps, aSession } = scoring();
    const { steps } = replay(LOWER.seed, LOWER.log);
    const outliving = { seed: LOWER.seed, log: [...LOWER.log, [steps, 1]] satisfies Log };
    const session = await aSession();

    const outlived = await refusedWith(await keepARound(posting(sent(outliving), session), deps));
    const otherBuild = await refusedWith(await keepARound(posting(sent(LOWER, { build: 'x' }), session), deps));

    expect(outlived).toEqual(REFUSED);
    expect(outlived).toEqual(otherBuild);
    expect(await store.bestOf(YOURS)).toBeUndefined();
  });

  it('answers 429 past 30 rounds a minute from one viewer, and takes them again a minute on', async () => {
    let at = NOW;
    const { deps, aSession } = scoring(aStore(), () => at);
    const session = await aSession();
    const statuses: number[] = [];

    for (let round = 0; round < 31; round++) {
      statuses.push((await keepARound(posting(sent(LOWER), session), deps)).status);
    }
    at += A_MINUTE_MS;
    statuses.push((await keepARound(posting(sent(LOWER), session), deps)).status);

    expect(statuses).toEqual([...Array(30).fill(200), 429, 200]);
  });

  it('logs no refusal naming the viewer', async () => {
    const { deps, aSession } = scoring();

    await keepARound(posting(sent(LOWER, { build: 'another-build' }), await aSession()), deps);

    expect(written).toEqual([expect.objectContaining({ severity: 'INFO', message: 'Bug run round refused' })]);
    expect(JSON.stringify(written)).not.toContain(A_USER.username);
  });
});
