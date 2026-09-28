import { describe, expect, it } from 'vitest';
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
import { LEGACY, SESSION } from './jar';
import { adopting, signIn, signOut, whoIsSignedIn } from './signing';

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
  const answer = await signIn(opening(), { application: THE_INSTANCE, sessions: store, send: instance.send, now: NOW });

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
      { application: THE_INSTANCE, sessions: store, send: lasting(SHORTEST_LIFETIME_SECONDS).send, now: NOW },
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
    const answer = await signIn(request, { application: THE_INSTANCE, sessions: aStore(), send: instance.send, now: NOW }); // biome-ignore format: one call a line

    expect(answer.status).toBe(status);
    expect(answer.headers.get('set-cookie')).toBeNull();
    expect(instance.sent).toEqual([]);
  });

  it('refuses a token the instance does not answer for, holding nothing', async () => {
    const instance = anInstance({ user: { status: 401 } });
    const answer = await signIn(opening(), { application: THE_INSTANCE, sessions: aStore(), send: instance.send, now: NOW }); // biome-ignore format: one call a line

    expect(answer.status).toBe(401);
    expect(answer.headers.get('set-cookie')).toBeNull();
  });

  it('is not offered where the deployment registered no application', async () => {
    const answer = await signIn(opening(), { application: undefined, sessions: aStore(), send: anInstance().send, now: NOW }); // biome-ignore format: one call a line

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
    });

    expect(ended.status).toBe(204);
    expect(instance.sent).toEqual([]);
    expect(attributesOf(ended)).toContain('Max-Age=0');
  });
});

describe('a browser still carrying the cookie the credential used to travel in', () => {
  const legacy = (over: { accessToken?: string; expiresAt?: number } = {}): string =>
    `theme=dark; ${LEGACY}=${encodeURIComponent(JSON.stringify({ accessToken: 'an-access-token', expiresAt: NOW + LIFETIME_SECONDS * SECONDS, ...over }))}`; // biome-ignore format: one cookie a line

  const arriving = (cookie: string, method = 'GET'): Request =>
    new Request('https://rebased.example.com/rebased-reviewer/2026?page=1', { method, headers: { cookie } });

  const adoptedBy = async (request: Request, store = aStore(), instance = anInstance()) => ({
    store,
    instance,
    answer: await adopting(request, { application: THE_INSTANCE, sessions: store, send: instance.send, now: NOW }),
  });

  const cookiesOf = (answer: Response | undefined): string[] => answer?.headers.getSetCookie() ?? [];

  it('stays signed in across the deploy: its token is held in a session, and it is sent back where it was', async () => {
    const { store, answer } = await adoptedBy(arriving(legacy()));
    const reference = cookiesOf(answer)
      .find((cookie) => cookie.startsWith(`${SESSION}=`))
      ?.split(';')[0]
      .slice(SESSION.length + 1);

    expect(answer?.status).toBe(307);
    expect(answer?.headers.get('location')).toBe('/rebased-reviewer/2026?page=1');
    expect(await store.held(reference ?? '', NOW)).toEqual({
      accessToken: 'an-access-token',
      expiresAt: NOW + LIFETIME_SECONDS * SECONDS,
    });
    expect(cookiesOf(answer).find((cookie) => cookie.startsWith(`${SESSION}=`))).toContain('HttpOnly');
  });

  it('is left without the old cookie, which any script on the page could read', async () => {
    const { answer } = await adoptedBy(arriving(legacy()));

    expect(cookiesOf(answer)).toContainEqual(expect.stringMatching(new RegExp(`^${LEGACY}=;.*Max-Age=0`)));
  });

  // A browser that drops a `Secure` cookie on plain HTTP keeps the old one, and is sent back here for good.
  it('is cleared of it by a cookie any page could have been sent, a plain-HTTP one included', async () => {
    const { answer } = await adoptedBy(arriving(legacy()));
    const cleared = cookiesOf(answer).find((cookie) => cookie.startsWith(`${LEGACY}=`)) ?? '';

    expect(cleared).toContain('Path=/');
    expect(cleared).not.toContain('Secure');
  });

  it('holds what the old cookie claims no longer than a day, the browser having written it', async () => {
    const { store, answer } = await adoptedBy(arriving(legacy({ expiresAt: NOW + 1e12 })), aStore(), lasting(null));
    const session = cookiesOf(answer).find((cookie) => cookie.startsWith(`${SESSION}=`)) ?? '';

    expect(session).toContain(`Max-Age=${A_DAY_SECONDS}`);
    expect(await store.held(session.split(';')[0].slice(SESSION.length + 1), NOW + A_DAY_SECONDS * SECONDS)).toBeUndefined(); // biome-ignore format: one expectation a line
  });

  it('holds what the old cookie claims no longer than the instance says its token has left', async () => {
    const { answer } = await adoptedBy(arriving(legacy()), aStore(), lasting(SHORTEST_LIFETIME_SECONDS));
    const session = cookiesOf(answer).find((cookie) => cookie.startsWith(`${SESSION}=`)) ?? '';

    expect(session).toContain(`Max-Age=${SHORTEST_LIFETIME_SECONDS}`);
  });

  it.each([
    ['a token the instance does not answer for', legacy(), anInstance({ user: { status: 401 } })],
    ['a token another application was issued', legacy(), anInstance(ANOTHER_APPLICATIONS)],
    ['a token the instance says has no time left', legacy(), lasting(0)],
    ['one already expired', legacy({ expiresAt: NOW }), anInstance()],
    ['one nothing wrote', `${LEGACY}=signed-in`, anInstance()],
  ])('is only cleared of %s, and signed in as nobody', async (_case, cookie, instance) => {
    const { answer } = await adoptedBy(arriving(cookie), aStore(), instance);

    expect(answer?.status).toBe(307);
    expect(cookiesOf(answer)).toEqual([expect.stringMatching(new RegExp(`^${LEGACY}=;`))]);
  });

  it('is only cleared of it where it holds a session already', async () => {
    const { answer, instance } = await adoptedBy(arriving(`${SESSION}=a-reference; ${legacy()}`));

    expect(cookiesOf(answer)).toEqual([expect.stringMatching(new RegExp(`^${LEGACY}=;`))]);
    expect(instance.sent).toEqual([]);
  });

  it.each([
    ['carrying none of it', arriving('theme=dark')],
    ['sending something other than a navigation', arriving(legacy(), 'POST')],
  ])('is let through untouched where the request is %s', async (_case, request) => {
    const { answer, instance } = await adoptedBy(request);

    expect(answer).toBeUndefined();
    expect(instance.sent).toEqual([]);
  });
});
