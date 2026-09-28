import { describe, expect, it } from 'vitest';
import { aRationing } from '../serving/rationing';
import {
  ANOTHER_APPLICATIONS,
  anInstance,
  LIFETIME_SECONDS,
  personalToken,
  revokeAsked,
  SHORTEST_LIFETIME_SECONDS,
  THE_INSTANCE,
  TOKEN_INFO,
  userAsked,
} from '../testing/authorisationDouble';
import { aStore } from '../testing/memoryStore';
import { SESSION } from './jar';
import { signIn, signOut, whoIsSignedIn } from './signing';

const NOW = Date.parse('2027-01-02T03:04:05.000Z');
const SECONDS = 1000;
const A_DAY_SECONDS = 86_400;

const THE_SERVICE = 'https://rebased.example.com/session';

const asking = (method: string, over: { cookie?: string; body?: string; presented?: string } = {}): Request =>
  new Request(THE_SERVICE, {
    method,
    headers: {
      ...(over.presented === undefined ? {} : { authorization: over.presented, 'content-type': 'application/json' }),
      ...(over.cookie === undefined ? {} : { cookie: over.cookie }),
    },
    body: over.body,
  });

const opening = (): Request => asking('POST', { presented: 'Bearer an-access-token' });

const referenceIn = (answer: Response): string | undefined =>
  new RegExp(`^${SESSION}=([^;]*)`).exec(answer.headers.get('set-cookie') ?? '')?.[1];

const attributesOf = (answer: Response): string[] =>
  (answer.headers.get('set-cookie') ?? '')
    .split(';')
    .slice(1)
    .map((attribute) => attribute.trim());

const signedIn = async (store = aStore(), instance = anInstance()) => {
  const answer = await signIn(opening(), {
    application: THE_INSTANCE,
    sessions: store,
    send: instance.send,
    now: NOW,
    rationing: aRationing(),
  });

  return { store, instance, answer, cookie: `theme=dark; ${SESSION}=${referenceIn(answer)}` };
};

const lasting = (expiresIn: number | null) =>
  anInstance({ tokenInfo: { body: { ...TOKEN_INFO, expires_in: expiresIn } } });

describe('signing in', () => {
  it('holds the authorisation here, and hands the browser a reference to it and nothing else', async () => {
    const { store, answer } = await signedIn();
    const reference = referenceIn(answer) ?? '';

    expect(answer.status).toBe(200);
    expect(reference).not.toBe('');
    expect(answer.headers.get('set-cookie')).not.toContain('an-access-token');
    expect(await store.held(reference, NOW)).toEqual({
      accessToken: 'an-access-token',
      expiresAt: NOW + LIFETIME_SECONDS * SECONDS,
    });
  });

  it('names nobody in the cookie, whose it is being the instance’s to answer', async () => {
    const { answer } = await signedIn();

    expect(answer.headers.get('set-cookie')).not.toMatch(/rebased-reviewer|42/);
  });

  it('answers who the instance says holds it, which is what the page that signed in sends them on by', async () => {
    const { answer, instance } = await signedIn();

    expect(userAsked(instance)?.headers.Authorization).toBe('Bearer an-access-token');
    expect(await answer.json()).toEqual({
      viewer: expect.objectContaining({ id: 42, username: 'rebased-reviewer' }),
      expiresIn: LIFETIME_SECONDS,
    });
  });

  it('sets a cookie no script reads, sent to no other site, at a path every route is under', async () => {
    const { answer } = await signedIn();

    expect(attributesOf(answer)).toEqual(
      expect.arrayContaining(['Path=/', 'HttpOnly', 'SameSite=Lax', 'Secure', `Max-Age=${LIFETIME_SECONDS}`]),
    );
  });

  it('keeps a session no longer than the instance says its token has left, whatever lifetime the tab sends', async () => {
    const store = aStore();
    const answer = await signIn(
      asking('POST', { presented: 'Bearer an-access-token', body: JSON.stringify({ expiresIn: LIFETIME_SECONDS }) }),
      {
        application: THE_INSTANCE,
        sessions: store,
        send: lasting(SHORTEST_LIFETIME_SECONDS).send,
        now: NOW,
        rationing: aRationing(),
      },
    );
    const reference = referenceIn(answer) ?? '';

    expect(attributesOf(answer)).toContain(`Max-Age=${SHORTEST_LIFETIME_SECONDS}`);
    expect(await answer.json()).toMatchObject({ expiresIn: SHORTEST_LIFETIME_SECONDS });
    expect(await store.held(reference, NOW + SHORTEST_LIFETIME_SECONDS * SECONDS - 1)).toBeDefined();
    expect(await store.held(reference, NOW + SHORTEST_LIFETIME_SECONDS * SECONDS)).toBeUndefined();
  });

  it.each([
    ['a lifetime longer than one', 1e9],
    ['no lifetime at all', null],
  ])('holds one no longer than a day, where the instance says its token has %s', async (_case, expiresIn) => {
    const store = aStore();
    const answer = await signIn(opening(), {
      application: THE_INSTANCE,
      sessions: store,
      send: lasting(expiresIn).send,
      now: NOW,
      rationing: aRationing(),
    });

    expect(attributesOf(answer)).toContain(`Max-Age=${A_DAY_SECONDS}`);
    expect(await store.held(referenceIn(answer) ?? '', NOW + A_DAY_SECONDS * SECONDS)).toBeUndefined();
  });

  it.each([
    ['another application was issued', ANOTHER_APPLICATIONS],
    ['that is the account’s own personal access token', personalToken()],
    ['the instance says has no time left', { tokenInfo: { body: { ...TOKEN_INFO, expires_in: 0 } } }],
  ])('opens a session only for a token this application was issued, and not for one %s', async (_case, answering) => {
    const answer = await signIn(opening(), {
      application: THE_INSTANCE,
      sessions: aStore(),
      send: anInstance(answering).send,
      now: NOW,
      rationing: aRationing(),
    });

    expect(answer.status).toBe(401);
    expect(answer.headers.get('set-cookie')).toBeNull();
  });

  // Another tab is still gathering with the token that session held, and a revoked one fails it midway.
  it('ends the session the browser already had when it signs in again, leaving its token to the tab holding it', async () => {
    const { store, cookie, answer: first } = await signedIn();
    const instance = anInstance();
    const again = await signIn(asking('POST', { cookie, presented: 'Bearer another-token' }), {
      application: THE_INSTANCE,
      sessions: store,
      send: instance.send,
      now: NOW,
      rationing: aRationing(),
    });

    expect(again.status).toBe(200);
    expect(await store.held(referenceIn(first) ?? '', NOW)).toBeUndefined();
    expect(revokeAsked(instance)).toBeUndefined();
    expect((await store.held(referenceIn(again) ?? '', NOW))?.accessToken).toBe('another-token');
  });

  it.each([
    // A header a form on another site cannot set, so no other site can sign a browser in as somebody.
    ['no credential presented', 401, asking('POST')],
    ['a credential in the body rather than presented', 401, asking('POST', { body: JSON.stringify({ accessToken: 'an-access-token' }) })], // biome-ignore format: one case a line
  ])('refuses %s, holding nothing and asking nobody', async (_case, status, request) => {
    const instance = anInstance();
    const answer = await signIn(request, { application: THE_INSTANCE, sessions: aStore(), send: instance.send, now: NOW, rationing: aRationing() }); // biome-ignore format: one call a line

    expect(answer.status).toBe(status);
    expect(answer.headers.get('set-cookie')).toBeNull();
    expect(instance.sent).toEqual([]);
  });

  it('refuses a token the instance does not answer for, holding nothing', async () => {
    const instance = anInstance({ user: { status: 401 } });
    const answer = await signIn(opening(), { application: THE_INSTANCE, sessions: aStore(), send: instance.send, now: NOW, rationing: aRationing() }); // biome-ignore format: one call a line

    expect(answer.status).toBe(401);
    expect(answer.headers.get('set-cookie')).toBeNull();
  });

  it('refuses a sign-in with 429, naming nobody, once its client has presented ten tokens this minute', async () => {
    const signing = { application: THE_INSTANCE, sessions: aStore(), send: anInstance().send, now: NOW, rationing: aRationing(() => NOW) }; // biome-ignore format: one call a line
    const from = (token: string) =>
      new Request(THE_SERVICE, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'x-forwarded-for': '203.0.113.1, 10.0.0.1' },
      });

    for (let token = 0; token < 10; token++) await signIn(from(`token-${token}`), signing);
    const answer = await signIn(from('one-more'), signing);

    expect(answer.status).toBe(429);
    expect(answer.headers.get('set-cookie')).toBeNull();
    expect(await answer.text()).not.toMatch(/rebased-reviewer|42/);
  });

  it('is not offered where the deployment registered no application', async () => {
    const answer = await signIn(opening(), { application: undefined, sessions: aStore(), send: anInstance().send, now: NOW, rationing: aRationing() }); // biome-ignore format: one call a line

    expect(answer.status).toBe(404);
  });
});

describe('who is signed in', () => {
  it('is whoever the instance answers for the session the cookie refers to, until it ends', async () => {
    const { store, cookie } = await signedIn();
    const answer = await whoIsSignedIn(asking('GET', { cookie }), {
      application: THE_INSTANCE,
      sessions: store,
      send: anInstance().send,
      now: NOW,
      rationing: aRationing(),
    });

    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({
      viewer: expect.objectContaining({ username: 'rebased-reviewer' }),
      expiresIn: LIFETIME_SECONDS,
    });
    expect(answer.headers.get('cache-control')).toBe('no-store');
  });

  it('is not known, rather than nobody, where the instance does not answer for the session held', async () => {
    const { store, cookie } = await signedIn();
    const answer = await whoIsSignedIn(asking('GET', { cookie }), {
      application: THE_INSTANCE,
      sessions: store,
      send: () => Promise.reject(new Error('offline')),
      now: NOW,
      rationing: aRationing(),
    });

    expect(answer.status).toBe(503);
  });

  it.each([
    ['no cookie', undefined],
    ['a reference nothing issued', `${SESSION}=made-up`],
    ['the credential the cookie used to carry', `${SESSION}=${encodeURIComponent(JSON.stringify({ accessToken: 'an-access-token', expiresAt: NOW + 1 }))}`], // biome-ignore format: one case a line
  ])('is nobody for %s, and the instance is not asked', async (_case, cookie) => {
    const instance = anInstance();
    const answer = await whoIsSignedIn(asking('GET', { cookie }), {
      application: THE_INSTANCE,
      sessions: aStore(),
      send: instance.send,
      now: NOW,
      rationing: aRationing(),
    });

    expect(answer.status).toBe(204);
    expect(instance.sent).toEqual([]);
  });

  it('is nobody once the lifetime the instance issued has passed', async () => {
    const { store, cookie } = await signedIn();
    const answer = await whoIsSignedIn(asking('GET', { cookie }), {
      application: THE_INSTANCE,
      sessions: store,
      send: anInstance().send,
      now: NOW + LIFETIME_SECONDS * SECONDS,
      rationing: aRationing(),
    });

    expect(answer.status).toBe(204);
  });
});

describe('signing out', () => {
  it('ends the session here and hands the authorisation back to the instance', async () => {
    const { store, cookie, answer } = await signedIn();
    const instance = anInstance();
    const ended = await signOut(asking('DELETE', { cookie }), {
      application: THE_INSTANCE,
      sessions: store,
      send: instance.send,
      now: NOW,
      rationing: aRationing(),
    });

    expect(ended.status).toBe(204);
    expect(await store.held(referenceIn(answer) ?? '', NOW)).toBeUndefined();
    expect(revokeAsked(instance)?.body).toContain('token=an-access-token');
    expect(ended.headers.get('set-cookie')).toMatch(new RegExp(`^${SESSION}=;`));
    expect(attributesOf(ended)).toContain('Max-Age=0');
  });

  it('is done here whatever the instance answers to being handed it back', async () => {
    const { store, cookie, answer } = await signedIn();
    const ended = await signOut(asking('DELETE', { cookie }), {
      application: THE_INSTANCE,
      sessions: store,
      send: () => Promise.reject(new Error('offline')),
      now: NOW,
      rationing: aRationing(),
    });

    expect(ended.status).toBe(204);
    expect(await store.held(referenceIn(answer) ?? '', NOW)).toBeUndefined();
  });

  it('forgets a cookie referring to nothing, with nothing to hand back', async () => {
    const instance = anInstance();
    const ended = await signOut(asking('DELETE', { cookie: `${SESSION}=made-up` }), {
      application: THE_INSTANCE,
      sessions: aStore(),
      send: instance.send,
      now: NOW,
      rationing: aRationing(),
    });

    expect(ended.status).toBe(204);
    expect(instance.sent).toEqual([]);
    expect(attributesOf(ended)).toContain('Max-Age=0');
  });
});
