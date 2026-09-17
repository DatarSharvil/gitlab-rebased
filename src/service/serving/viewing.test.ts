import { describe, expect, it, vi } from 'vitest';
import type { Viewer } from '../authorising/authorisation';
import { AUTHORISATION } from '../authorising/browser';
import { anInstance, LIFETIME_SECONDS, THE_INSTANCE, userAsked } from '../testing/authorisationDouble';
import type { Provenance } from './store';
import { sameInstance, theirOwnPage, type Viewing, whoIsLooking, whoIsSending } from './viewing';

const NOW = Date.parse('2027-01-02T03:04:05.000Z');

/** Longer than any deadline a page can be held for and still be a page somebody is waiting on. */
const A_MINUTE = 60_000;

/** The account `authorisation_double` has the instance answer for, as a report's subject names one. */
const THE_VIEWER_ID = 42;
const THEIR_SUBJECT_ID = `gid://gitlab/User/${THE_VIEWER_ID}`;

const GATHERED: Provenance = {
  instanceUrl: THE_INSTANCE.instanceUrl,
  gatheredAt: '2027-01-01T00:00:00.000Z',
  tokenOwner: 'subject',
};

const sent = (over: { accessToken?: string; expiresAt?: number } = {}): Headers =>
  new Headers({
    cookie: `theme=dark; ${AUTHORISATION}=${encodeURIComponent(
      JSON.stringify({ accessToken: 'an-access-token', expiresAt: NOW + LIFETIME_SECONDS * 1000, ...over }),
    )}`,
  });

const looking = (over: Partial<Viewer> = {}, instanceUrl: string = THE_INSTANCE.instanceUrl): Viewing => ({
  instanceUrl,
  viewer: { id: THE_VIEWER_ID, username: 'rebased-reviewer', name: 'A Reviewer', avatarUrl: null, ...over },
});

describe('who is looking at a page', () => {
  // Never the cookie's claim: the cookie carries a token, and what that token is for is the
  // instance's answer. Both halves are asserted here, because the request the rules below count is
  // the one that makes the difference between the two.
  it('is whoever the instance answers for the authorisation the request carried', async () => {
    const instance = anInstance();

    const who = await whoIsLooking(THE_INSTANCE, sent(), instance.send, NOW);

    expect(userAsked(instance)?.headers.Authorization).toBe('Bearer an-access-token');
    expect(who?.viewer.id).toBe(THE_VIEWER_ID);
    // The instance that answered, which is what the answer is about: an account number means
    // nothing without one.
    expect(who?.instanceUrl).toBe(THE_INSTANCE.instanceUrl);
  });

  it.each([
    ['carried no cookie at all, which is every visit by a stranger', new Headers()],
    ['carried somebody else’s cookies and none of ours', new Headers({ cookie: 'theme=dark' })],
    ['carried one nothing wrote', new Headers({ cookie: `${AUTHORISATION}=signed-in` })],
  ])('is nobody where the request %s', async (_case, headers) => {
    const instance = anInstance();

    expect(await whoIsLooking(THE_INSTANCE, headers, instance.send, NOW)).toBeUndefined();
    expect(instance.sent).toEqual([]);
  });

  // A page open past the lifetime the instance issued is a page whose reader has been signed out,
  // and asking about an expired token is a request that answers nothing.
  it('is nobody once the authorisation has expired, without asking the instance', async () => {
    const instance = anInstance();

    expect(await whoIsLooking(THE_INSTANCE, sent({ expiresAt: NOW }), instance.send, NOW)).toBeUndefined();
    expect(instance.sent).toEqual([]);
  });

  // A deployment that registered none has no instance to ask, and a cookie left from one that has
  // since dropped its registration would otherwise send a bearer token wherever this guessed.
  it('is nobody where the deployment registered no application, nothing being asked', async () => {
    const instance = anInstance();

    expect(await whoIsLooking(undefined, sent(), instance.send, NOW)).toBeUndefined();
    expect(instance.sent).toEqual([]);
  });

  // The page is a report, and the report is served whether or not the instance is reachable. A
  // viewer nobody could identify is a viewer who is not the subject, which is the open form.
  it.each([
    ['refuses to say whose it is', anInstance({ user: { status: 401 } })],
    ['answers with nobody recognisable', anInstance({ user: { body: { name: 'A Reviewer' } } })],
    ['cannot be reached at all', { sent: [], send: () => Promise.reject(new Error('offline')) } as never],
  ])('is nobody, rather than a failure, where the instance %s', async (_case, instance) => {
    expect(await whoIsLooking(THE_INSTANCE, sent(), instance.send, NOW)).toBeUndefined();
  });

  // An instance that accepts the connection and then says nothing is the case no failure reports:
  // this is asked while a reader waits for a page, so the request carries the deadline it is given.
  it('asks with a deadline, so a page is not held open for as long as an instance cares to', async () => {
    const waiting: AbortSignal[] = [];
    const send: typeof fetch = async (_input, init) => {
      waiting.push(init?.signal as AbortSignal);
      return new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('gone')))); // prettier-ignore
    };

    vi.useFakeTimers();
    try {
      const asking = whoIsLooking(THE_INSTANCE, sent(), send, NOW);

      expect(waiting[0]?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(A_MINUTE);
      expect(await asking).toBeUndefined();
      expect(waiting[0]?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

const presented = (header: string): Headers => new Headers({ authorization: header });

// A sender is not a navigation, so nothing about it is a cookie: a route authorised by one is a
// route another site can have a reader's browser reach, and this one writes to the store.
describe('who is sending a report', () => {
  it('is whoever the instance answers for the credential the request presented', async () => {
    const instance = anInstance();

    const who = await whoIsSending(THE_INSTANCE, presented('Bearer an-access-token'), instance.send);

    expect(userAsked(instance)?.headers.Authorization).toBe('Bearer an-access-token');
    expect(who?.viewer.id).toBe(THE_VIEWER_ID);
    expect(who?.instanceUrl).toBe(THE_INSTANCE.instanceUrl);
  });

  it.each([
    ['presented nothing at all', new Headers()],
    ['presented a scheme with no credential after it', presented('Bearer')],
    ['presented another scheme entirely', presented('Basic an-access-token')],
    // The cookie is what a browser sends whoever asked it to, and it is not read here at all.
    ['carried the cookie a page is rendered off instead', sent()],
  ])('is nobody where the request %s, nothing being asked', async (_case, headers) => {
    const instance = anInstance();

    expect(await whoIsSending(THE_INSTANCE, headers, instance.send)).toBeUndefined();
    expect(instance.sent).toEqual([]);
  });

  it('is nobody where the deployment registered no application, there being none to ask', async () => {
    const instance = anInstance();

    expect(await whoIsSending(undefined, presented('Bearer an-access-token'), instance.send)).toBeUndefined();
    expect(instance.sent).toEqual([]);
  });

  it.each([
    ['refuses to say whose it is', anInstance({ user: { status: 401 } })],
    ['answers with nobody recognisable', anInstance({ user: { body: { name: 'A Reviewer' } } })],
    ['cannot be reached at all', { sent: [], send: () => Promise.reject(new Error('offline')) } as never],
  ])('is nobody, rather than a failure, where the instance %s', async (_case, instance) => {
    expect(await whoIsSending(THE_INSTANCE, presented('Bearer an-access-token'), instance.send)).toBeUndefined();
  });

  it('asks with a deadline, so a sender cannot hold a request open for as long as it cares to', async () => {
    const waiting: AbortSignal[] = [];
    const send: typeof fetch = async (_input, init) => {
      waiting.push(init?.signal as AbortSignal);
      return new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('gone')))); // prettier-ignore
    };

    vi.useFakeTimers();
    try {
      const asking = whoIsSending(THE_INSTANCE, presented('Bearer an-access-token'), send);

      expect(waiting[0]?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(A_MINUTE);
      expect(await asking).toBeUndefined();
      expect(waiting[0]?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

// An account number is an instance's own, so every comparison of one to another turns on this.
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
    // Two unreadable addresses are not one instance: neither names any.
    ['nothing at all on either side', '', '', false],
  ])('is %s', (_case, one, other, expected) => {
    expect(sameInstance(one, other)).toBe(expected);
  });
});

describe('whether the page is the viewer’s own', () => {
  it('is so where the instance answered for the account the report is about', () => {
    expect(theirOwnPage(looking(), { id: THEIR_SUBJECT_ID }, GATHERED)).toBe(true);
  });

  it('is not so for a viewer with no authorisation, which is every page as anyone reads it', () => {
    expect(theirOwnPage(undefined, { id: THEIR_SUBJECT_ID }, GATHERED)).toBe(false);
  });

  it('is not so for somebody else signed in, which is the answer that would be an incident', () => {
    expect(theirOwnPage(looking({ id: 7 }), { id: THEIR_SUBJECT_ID }, GATHERED)).toBe(false);
  });

  // Account numbers are an instance's own, so user 42 on one is nobody in particular on another —
  // and a store holds reports from more than one, which is why the row carries where it came from.
  it('is not so where the report was gathered from another instance than the one that answered', () => {
    const elsewhere = { ...GATHERED, instanceUrl: 'https://gitlab.elsewhere.example' };

    expect(theirOwnPage(looking(), { id: THEIR_SUBJECT_ID }, elsewhere)).toBe(false);
  });

  // The address a run recorded and the one a deployment registered are two spellings people type,
  // and a trailing slash is not another instance.
  it.each([
    ['a trailing slash', `${THE_INSTANCE.instanceUrl}/`],
    ['a host in another case', 'https://GitLab.example.com'],
  ])('is so where the two name one instance with %s', (_case, instanceUrl) => {
    expect(theirOwnPage(looking(), { id: THEIR_SUBJECT_ID }, { ...GATHERED, instanceUrl })).toBe(true);
  });

  it.each([
    ['an address that is not one', 'gitlab.example.com'],
    ['nothing at all', ''],
  ])('is not so where the report records %s as its instance', (_case, instanceUrl) => {
    expect(theirOwnPage(looking(), { id: THEIR_SUBJECT_ID }, { ...GATHERED, instanceUrl })).toBe(false);
  });

  // The subject of a report is a global id, and the viewer is an account number. Anything that is
  // not exactly one person's global id matches nobody rather than whoever it reads as.
  it.each([
    ['a group of that number', 'gid://gitlab/Group/42'],
    ['a global id of another kind', 'gid://gitlab/User/42/something'],
    ['the number alone', '42'],
    ['a username where an id was expected', 'rebased-reviewer'],
    ['nothing at all', ''],
  ])('is not so where the report names its subject by %s', (_case, id) => {
    expect(theirOwnPage(looking(), { id }, GATHERED)).toBe(false);
  });

  // Every case above reads as met on a comparison that answers no to everything, so this is what
  // says the two sides really are the shapes they are: a global id the report schema writes, and
  // an account number the instance answers with.
  it('was compared between a subject a report names and a viewer an instance answered for', async () => {
    const who = await whoIsLooking(THE_INSTANCE, sent(), anInstance().send, NOW);

    expect(who?.viewer.id).toBe(THE_VIEWER_ID);
    expect(THEIR_SUBJECT_ID).toMatch(/^gid:\/\/gitlab\/User\/\d+$/);
  });
});
