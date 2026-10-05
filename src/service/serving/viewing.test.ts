import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Health, type InstanceFailure, instanceHealth } from '../logging/health';
import { SESSION } from '../session/jar';
import {
  ANOTHER_APPLICATIONS,
  anInstance,
  type Instance,
  LIFETIME_SECONDS,
  personalToken,
  THE_INSTANCE,
  TOKEN_INFO,
  userAsked,
} from '../testing/authorisationDouble';
import { writtenLines } from '../testing/stdout';
import { aRationing, RATIONED } from './rationing';
import { sameInstance, whoIsSending, whoseSessionItIs } from './viewing';

const NOW = Date.parse('2027-01-02T03:04:05.000Z');

const A_MINUTE = 60_000;

const THE_VIEWER_ID = 42;

const credential = (accessToken = 'an-access-token') => ({ accessToken, expiresAt: NOW + LIFETIME_SECONDS * 1000 });

let said: Record<string, unknown>[] = [];

beforeEach(() => {
  said = writtenLines();
});

afterEach(() => vi.restoreAllMocks());

describe('what looking up a viewer writes about the instance', () => {
  afterEach(() => vi.useRealTimers());

  const unanswered: typeof fetch = async (_input, init) =>
    new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('gone'))));

  const lookingWith = (send: typeof fetch, health: Health<InstanceFailure>) =>
    whoseSessionItIs(THE_INSTANCE, credential(), send, health, aRationing());

  it('writes it stopping once, however many lookups time out, and each page is still served to nobody', async () => {
    const health = instanceHealth();

    vi.useFakeTimers();
    for (let lookup = 0; lookup < 10; lookup++) {
      const asking = lookingWith(unanswered, health);

      await vi.advanceTimersByTimeAsync(A_MINUTE);
      expect(await asking).toBeUndefined();
    }

    expect(said).toEqual([
      expect.objectContaining({ severity: 'WARNING', message: 'Instance stopped answering', reason: 'timeout' }),
    ]);
  });

  it('writes it answering again once, with how long it was out, and serves the viewer it answered for', async () => {
    let at = NOW;
    const health = instanceHealth(() => at);
    const offline = () => Promise.reject(new TypeError('fetch failed'));

    await lookingWith(offline, health);
    at += 12_000;
    await lookingWith(offline, health);

    expect((await lookingWith(anInstance().send, health))?.viewer.id).toBe(THE_VIEWER_ID);
    await lookingWith(anInstance().send, health);

    expect(said.map(({ message }) => message)).toEqual(['Instance stopped answering', 'Instance answering again']);
    expect(said[0]).toMatchObject({ reason: 'network' });
    expect(said[1]).toMatchObject({ severity: 'INFO', seconds_out: 12 });
  });

  it('writes an instance failing to answer as a status, and one refusing a credential as nothing', async () => {
    const health = instanceHealth();

    await lookingWith(anInstance({ user: { status: 401 } }).send, health);
    expect(said).toEqual([]);

    await lookingWith(anInstance({ user: { status: 503 } }).send, health);
    expect(said).toEqual([expect.objectContaining({ reason: 'status' })]);
  });
});

const presented = (header: string): Headers => new Headers({ authorization: header });

const askedAfresh = (application: typeof THE_INSTANCE | undefined, headers: Headers, send: typeof fetch) =>
  whoIsSending(application, headers, send, instanceHealth(), aRationing());

describe('who is sending a report', () => {
  it('is whoever the instance answers for the credential the request presented', async () => {
    const instance = anInstance();

    const who = await askedAfresh(THE_INSTANCE, presented('Bearer an-access-token'), instance.send);

    expect(userAsked(instance)?.headers.Authorization).toBe('Bearer an-access-token');
    expect(who).toMatchObject({ viewer: { id: THE_VIEWER_ID }, instanceUrl: THE_INSTANCE.instanceUrl });
  });

  it.each([
    ['presented nothing at all', new Headers()],
    ['presented a scheme with no credential after it', presented('Bearer')],
    ['presented another scheme entirely', presented('Basic an-access-token')],
    // The cookie is what a browser sends whoever asked it to, and it is not read here at all.
    ['carried the cookie a page is rendered off instead', new Headers({ cookie: `${SESSION}=a-reference` })],
  ])('is nobody where the request %s, nothing being asked', async (_case, headers) => {
    const instance = anInstance();

    expect(await askedAfresh(THE_INSTANCE, headers, instance.send)).toBeUndefined();
    expect(instance.sent).toEqual([]);
  });

  it('is nobody where the deployment registered no application, there being none to ask', async () => {
    const instance = anInstance();

    expect(await askedAfresh(undefined, presented('Bearer an-access-token'), instance.send)).toBeUndefined();
    expect(instance.sent).toEqual([]);
  });

  it.each([
    ['refuses to say whose it is', anInstance({ user: { status: 401 } })],
    ['answers with nobody recognisable', anInstance({ user: { body: { name: 'A Reviewer' } } })],
    ['cannot be reached at all', { sent: [], send: () => Promise.reject(new Error('offline')) } as never],
    ['cannot say what the token is', anInstance({ tokenInfo: { status: 503 } })],
  ])('is nobody, rather than a failure, where the instance %s', async (_case, instance) => {
    expect(await askedAfresh(THE_INSTANCE, presented('Bearer an-access-token'), instance.send)).toBeUndefined();
  });

  it('accepts a publish with the subject’s personal access token, which is what the CLI sends', async () => {
    const instance = anInstance(personalToken());

    const who = await askedAfresh(THE_INSTANCE, presented('Bearer a-personal-access-token'), instance.send);

    expect(who).toMatchObject({ viewer: { id: THE_VIEWER_ID } });
  });
});

const A_PROXY = '10.0.0.1';

/** Runway appends the address it saw and then its own, after whatever the client sent. */
const forwarded = (token: string, client: string, claimed?: string): Headers =>
  new Headers({
    authorization: `Bearer ${token}`,
    'x-forwarded-for': [claimed, client, A_PROXY].filter(Boolean).join(', '),
  });

const tokensAsked = ({ sent }: Instance): string[] =>
  sent.filter(({ url }) => url.endsWith('/oauth/token/info')).map(({ headers }) => headers.Authorization);

const settled = () => new Promise((resolve) => setImmediate(resolve));

describe('what a session’s token costs at the instance', () => {
  it('asks the instance once about a session’s token looked up twice at once', async () => {
    const instance = anInstance();
    const rationing = aRationing(() => NOW);
    const lookingUp = () => whoseSessionItIs(THE_INSTANCE, credential(), instance.send, instanceHealth(), rationing);

    const both = await Promise.all([lookingUp(), lookingUp()]);

    expect(both.map((who) => who?.viewer.id)).toEqual([THE_VIEWER_ID, THE_VIEWER_ID]);
    expect(tokensAsked(instance)).toHaveLength(1);
  });

  it('asks the instance about one verified token at most once a minute, and about at most four at once', async () => {
    let at = NOW;
    const rationing = aRationing(() => at);
    const references = Array.from({ length: 6 }, (_, n) => `held-${n}`);
    const instance = anInstance();
    const answering: { readonly url: string; readonly answer: () => void }[] = [];
    const held: typeof fetch = (input, init) =>
      new Promise((resolve) =>
        answering.push({ url: String(input), answer: () => resolve(instance.send(input, init)) }),
      );
    const answerAll = () => {
      for (const { answer } of answering.splice(0)) answer();
    };
    const lookingAt = (token: string) =>
      whoseSessionItIs(THE_INSTANCE, credential(token), held, instanceHealth(), rationing);

    const everyone = Promise.all(references.map(lookingAt));
    await settled();
    const atOnce = answering.filter(({ url }) => url.endsWith('/oauth/token/info')).length;
    answerAll();
    await settled();
    answerAll();

    expect(atOnce).toBe(4);
    expect((await everyone).every((who) => who?.viewer.id === THE_VIEWER_ID)).toBe(true);
    expect(tokensAsked(instance)).toHaveLength(6);

    const again = lookingAt(references[0]);
    await settled();
    answerAll();

    expect((await again)?.viewer.id).toBe(THE_VIEWER_ID);
    expect(tokensAsked(instance)).toHaveLength(6);

    at += A_MINUTE;
    const aMinuteOn = lookingAt(references[0]);
    await settled();
    answerAll();
    await aMinuteOn;

    expect(tokensAsked(instance)).toHaveLength(7);
  });
});

describe('what a presented token costs at the instance', () => {
  it('asks the instance again about a token it vouched for once the instance said the token has expired', async () => {
    let at = NOW;
    const rationing = aRationing(() => at);
    const instance = anInstance({ tokenInfo: { body: { ...TOKEN_INFO, expires_in: 10 } } });
    const sending = () =>
      whoIsSending(THE_INSTANCE, forwarded('expiring', '203.0.113.1'), instance.send, instanceHealth(), rationing);

    await sending();
    at += 10_000;
    await sending();

    expect(tokensAsked(instance)).toHaveLength(2);
  });

  it('asks the instance once about a token presented twice at once', async () => {
    const rationing = aRationing(() => NOW);
    const instance = anInstance();
    const sending = () =>
      whoIsSending(THE_INSTANCE, forwarded('twice', '203.0.113.1'), instance.send, instanceHealth(), rationing);

    const both = await Promise.all([sending(), sending()]);

    expect(both.every((who) => typeof who === 'object')).toBe(true);
    expect(tokensAsked(instance)).toHaveLength(1);
  });

  it('asks the instance about at most ten unverified tokens a minute from one client, and two hundred across all', async () => {
    let at = NOW;
    const rationing = aRationing(() => at);
    const instance = anInstance();
    const sending = (token: string, client: string, claimed?: string) =>
      whoIsSending(THE_INSTANCE, forwarded(token, client, claimed), instance.send, instanceHealth(), rationing);
    const clients = Array.from({ length: 20 }, (_, n) => `203.0.113.${n + 1}`);

    const fromOne = await Promise.all(
      Array.from({ length: 11 }, (_, n) => sending(`token-${n}`, clients[0], `198.51.100.${n}`)),
    );
    const fromTheRest = await Promise.all(
      clients.slice(1).flatMap((client) => Array.from({ length: 10 }, (_, n) => sending(`${client}-${n}`, client))),
    );
    const beyondAll = await sending('one-more', '192.0.2.1');

    expect(fromOne.slice(0, 10).every((who) => typeof who === 'object')).toBe(true);
    expect(fromOne[10]).toBe(RATIONED);
    expect(fromTheRest.every((who) => typeof who === 'object')).toBe(true);
    expect(beyondAll).toBe(RATIONED);
    expect(tokensAsked(instance)).toHaveLength(200);

    at += A_MINUTE;

    expect(typeof (await sending('a-minute-on', clients[0]))).toBe('object');
  });

  it('asks the instance about a refused token once a minute, whichever client presents it', async () => {
    let at = NOW;
    const rationing = aRationing(() => at);
    const instance = anInstance(ANOTHER_APPLICATIONS);
    const sending = (client: string) =>
      whoIsSending(THE_INSTANCE, forwarded('refused', client), instance.send, instanceHealth(), rationing);

    const answers = [await sending('203.0.113.1'), await sending('203.0.113.2')];

    expect(answers).toEqual([undefined, undefined]);
    expect(tokensAsked(instance)).toHaveLength(1);

    at += A_MINUTE;
    await sending('203.0.113.1');

    expect(tokensAsked(instance)).toHaveLength(2);
  });

  it('asks the instance about a token it vouched for once a minute, and counts down the whole seconds it has left', async () => {
    let at = NOW;
    const rationing = aRationing(() => at);
    const instance = anInstance();
    const sending = () =>
      whoIsSending(THE_INSTANCE, forwarded('vouched', '203.0.113.1'), instance.send, instanceHealth(), rationing);

    await sending();
    at += 20_500;
    const later = await sending();

    expect(tokensAsked(instance)).toHaveLength(1);
    expect(later).toMatchObject({ secondsLeft: LIFETIME_SECONDS - 21 });
  });

  it('asks again about a token the instance did not answer for, that being no refusal', async () => {
    const rationing = aRationing(() => NOW);
    const instance = anInstance({ tokenInfo: { status: 503 } });

    await whoIsSending(
      THE_INSTANCE,
      forwarded('unanswered', '203.0.113.1'),
      instance.send,
      instanceHealth(),
      rationing,
    );
    await whoIsSending(
      THE_INSTANCE,
      forwarded('unanswered', '203.0.113.1'),
      instance.send,
      instanceHealth(),
      rationing,
    );

    expect(tokensAsked(instance)).toHaveLength(2);
  });
});

describe('whether two addresses name one instance', () => {
  it.each([
    ['the same address twice', THE_INSTANCE.instanceUrl, THE_INSTANCE.instanceUrl, true],
    ['a trailing slash on one', THE_INSTANCE.instanceUrl, `${THE_INSTANCE.instanceUrl}/`, true],
    ['a host spelled in another case', THE_INSTANCE.instanceUrl, 'https://GitLab.example.com', true],
    // An instance can be served from under a path, so the path is part of which instance it is.
    ['an instance under a path', 'https://example.com/gitlab', 'https://example.com/gitlab/', true],
    ['two different hosts', THE_INSTANCE.instanceUrl, 'https://gitlab.elsewhere.example', false],
    ['one under a path the other is not', 'https://example.com/gitlab', 'https://example.com', false],
    ['an address that is not one', THE_INSTANCE.instanceUrl, 'gitlab.example.com', false],
    ['nothing at all', THE_INSTANCE.instanceUrl, '', false],
    ['nothing at all on either side', '', '', false],
  ])('is %s', (_case, one, other, expected) => {
    expect(sameInstance(one, other)).toBe(expected);
  });
});
