import { describe, expect, it } from 'vitest';
import {
  anInstance,
  LIFETIME_SECONDS,
  revokeAsked,
  SHORTEST_LIFETIME_SECONDS,
  THE_INSTANCE,
  tokenAsked,
  userAsked,
} from '../testing/authorisationDouble';
import { aBrowser, type HeldBrowser } from '../testing/browserDouble';
import {
  beginAuthorisation,
  completeAuthorisation,
  credentialPresented,
  failureIn,
  GRANT,
  presenting,
  RETURN_PATH,
  revokeAuthorisation,
  whoHolds,
} from './authorisation';
import { authorisationIn } from './browser';

const ORIGIN = 'https://rebased.example.org';
const REPORT = '/rebased-reviewer/2026';
const AUTHORISED_AT = Date.parse('2027-01-02T03:04:05.000Z');

/** Spelled here because two cases have to read what the module kept, and one has to poison it. */
const PENDING = 'rebased.authorising';

const asking = async (browser: HeldBrowser, returnTo = REPORT): Promise<URL> =>
  new URL(await beginAuthorisation(THE_INSTANCE, { origin: ORIGIN, returnTo }, browser));

/** The address the instance sends a browser back to once the person at it has said yes. */
const returned = (request: URL, over: Record<string, string> = {}): URL => {
  const back = new URL(RETURN_PATH, ORIGIN);

  back.search = new URLSearchParams({
    code: 'an-authorisation-code',
    state: request.searchParams.get('state') ?? '',
    ...over,
  }).toString();
  return back;
};

const formIn = (body: string): URLSearchParams => new URLSearchParams(body);

const digestOf = async (verifier: string): Promise<string> =>
  btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', ''); // prettier-ignore

/** Everything either half of the browser is holding, for the rules about what it must not be. */
const everythingIn = (browser: HeldBrowser): string =>
  [...browser.tab.holding().map((key) => browser.tab.getItem(key)), browser.jar.read()].join();

const verifierIn = (browser: HeldBrowser): string => JSON.parse(browser.tab.getItem(PENDING) ?? '{}').verifier;

describe('the authorisation a browser asks for', () => {
  it('is an authorisation code, proved by a challenge the instance cannot reverse', async () => {
    const request = await asking(aBrowser());

    expect(request.origin + request.pathname).toBe(`${THE_INSTANCE.instanceUrl}/oauth/authorize`);
    expect(request.searchParams.get('response_type')).toBe('code');
    expect(request.searchParams.get('client_id')).toBe(THE_INSTANCE.clientId);
    expect(request.searchParams.get('redirect_uri')).toBe(`${ORIGIN}${RETURN_PATH}`);
    // `plain` would put the verifier in the address bar, which is the whole of what this protects.
    expect(request.searchParams.get('code_challenge_method')).toBe('S256');
  });

  it('proves it with the digest of the verifier it kept, which is the one it will send back', async () => {
    const browser = aBrowser();
    const request = await asking(browser);

    // 32 bytes as base64url, the upper end of what RFC 7636 allows a verifier to carry.
    expect(verifierIn(browser)).toHaveLength(43);
    expect(request.searchParams.get('code_challenge')).toBe(await digestOf(verifierIn(browser)));
  });

  // The verifier is what proves the code. A cookie would send it to the server on every request
  // for the length of the flow, which is a secret travelling for no reason.
  it('keeps that verifier in the tab and out of the cookie, nothing needing it anywhere else', async () => {
    const browser = aBrowser();
    await asking(browser);

    expect(browser.tab.holding()).toEqual([PENDING]);
    expect(browser.jar.read()).toBe('');
  });

  // The scope is read access to everything the person can see, and GitLab offers nothing narrower
  // for a report of their own work. Offline access is not asked for, so there is no refresh token.
  it('asks for the one grant, and for no access while nobody is present', async () => {
    const request = await asking(aBrowser());

    expect(request.searchParams.get('scope')).toBe(GRANT);
    expect(request.searchParams.get('scope')).not.toContain('offline');
    expect(request.searchParams.get('access_type')).toBeNull();
  });

  // A browser cannot hold one, and a public client that sends one is refused with `invalid_client`.
  it('carries no client secret, there being nowhere in a browser to keep one', async () => {
    const request = await asking(aBrowser());

    expect(request.searchParams.get('client_secret')).toBeNull();
    expect(request.searchParams.get('confidential')).toBeNull();
  });

  // Every endpoint is hung off the address the application was registered with, and a self-managed
  // instance can be served from under a path.
  it('goes to the instance where it is served from, path and all', async () => {
    const under = { ...THE_INSTANCE, instanceUrl: 'https://example.com/gitlab' };
    const request = new URL(await beginAuthorisation(under, { origin: ORIGIN, returnTo: REPORT }, aBrowser()));

    expect(request.pathname).toBe('/gitlab/oauth/authorize');
  });

  it('is a fresh verifier and a fresh state each time, so neither can be replayed', async () => {
    const one = await asking(aBrowser());
    const other = await asking(aBrowser());

    expect(one.searchParams.get('state')).not.toBe(other.searchParams.get('state'));
    expect(one.searchParams.get('code_challenge')).not.toBe(other.searchParams.get('code_challenge'));
  });
});

describe('the authorisation a browser comes back with', () => {
  it('is exchanged for a token with the verifier, and for nobody without one', async () => {
    const browser = aBrowser();
    const request = await asking(browser);
    const instance = anInstance();
    const verifier = verifierIn(browser);

    await completeAuthorisation(THE_INSTANCE, returned(request), browser, instance.send, AUTHORISED_AT);
    const exchange = tokenAsked(instance);
    const form = formIn(exchange?.body ?? '');

    expect(exchange?.method).toBe('POST');
    expect(form.get('grant_type')).toBe('authorization_code');
    expect(form.get('code_verifier')).toBe(verifier);
    expect(form.get('code')).toBe('an-authorisation-code');
    expect(form.get('redirect_uri')).toBe(`${ORIGIN}${RETURN_PATH}`);
    expect(form.get('client_secret')).toBeNull();
  });

  // Nothing says which lifetime an instance is set to until a token arrives carrying it, and the
  // floor runs out at the finish line of a run the length of a gather.
  it.each([
    ['what a hosted instance issues', LIFETIME_SECONDS],
    ['the shortest a self-managed one can be set to', SHORTEST_LIFETIME_SECONDS],
  ])('expires when the instance said it would, given %s', async (_case, lifetime) => {
    const browser = aBrowser();
    const request = await asking(browser);
    const instance = anInstance({ token: { body: { access_token: 'an-access-token', expires_in: lifetime } } });

    const { authorisation } = await completeAuthorisation(THE_INSTANCE, returned(request), browser, instance.send, AUTHORISED_AT); // prettier-ignore

    expect(authorisation.expiresAt).toBe(AUTHORISED_AT + lifetime * 1000);
  });

  // The cookie and not the tab, because a server cannot choose what to render without it, and a
  // second tab is a browser that is still signed in.
  it('is left in the cookie, which is what signed in means', async () => {
    const browser = aBrowser();
    const request = await asking(browser);

    const { authorisation } = await completeAuthorisation(THE_INSTANCE, returned(request), browser, anInstance().send, AUTHORISED_AT); // prettier-ignore

    expect(authorisationIn(browser.jar, AUTHORISED_AT)).toEqual(authorisation);
  });

  // Whose it is would be a claim anyone with the console open could rewrite, and the answer it
  // rewrote is somebody else's private figures. Only the token travels; `whoHolds` answers the rest.
  it('carries what it may read with and not whose it is, that not being the browser’s to assert', async () => {
    const browser = aBrowser();
    const request = await asking(browser);

    await completeAuthorisation(THE_INSTANCE, returned(request), browser, anInstance().send, AUTHORISED_AT);

    expect(browser.jar.read()).not.toContain('rebased-reviewer');
    expect(authorisationIn(browser.jar, AUTHORISED_AT)).toEqual({
      accessToken: 'an-access-token',
      expiresAt: AUTHORISED_AT + LIFETIME_SECONDS * 1000,
    });
  });

  // GitLab answers with one whether or not it was asked for, and keeping it is what would make an
  // authorisation renewable with nobody present.
  it('keeps no refresh token, so nothing here can renew an authorisation', async () => {
    const browser = aBrowser();
    const request = await asking(browser);

    await completeAuthorisation(THE_INSTANCE, returned(request), browser, anInstance().send, AUTHORISED_AT);

    expect(everythingIn(browser)).not.toContain('refresh');
  });

  it('comes back to the page it was asked from', async () => {
    const browser = aBrowser();
    const request = await asking(browser);

    const { returnTo } = await completeAuthorisation(THE_INSTANCE, returned(request), browser, anInstance().send, AUTHORISED_AT); // prettier-ignore

    expect(returnTo).toBe(REPORT);
  });

  // The page to come back to sits in the tab, which anyone with the console open can write. An
  // absolute address there sends the browser off this origin the moment it signs in — and a
  // browser resolving one reads more strings as absolute than a reader of them does.
  it.each([
    ['an absolute address', 'https://phishing.example.net/rebased-reviewer/2026'],
    ['a scheme-relative one, which is an origin too', '//phishing.example.net/rebased-reviewer/2026'],
    ['one whose slashes are backslashes, which a browser reads as the same thing', '/\\phishing.example.net'],
    ['one of each', '/\\/phishing.example.net'],
    ['one no reader can resolve', 'https://'],
  ])('comes back to this origin and no other, where the tab held %s', async (_case, poisoned) => {
    const browser = aBrowser();
    const request = await asking(browser, poisoned);

    const { returnTo } = await completeAuthorisation(THE_INSTANCE, returned(request), browser, anInstance().send, AUTHORISED_AT); // prettier-ignore

    expect(returnTo).toBe('/');
  });

  // The one written is always a path, so this is a value nobody here sets. It resolves onto this
  // origin, which is the only question asked of it.
  it('comes back to where a relative address resolves, that being somewhere here', async () => {
    const browser = aBrowser();
    const request = await asking(browser, 'rebased-reviewer/2026');

    const { returnTo } = await completeAuthorisation(THE_INSTANCE, returned(request), browser, anInstance().send, AUTHORISED_AT); // prettier-ignore

    expect(returnTo).toBe('/rebased-reviewer/2026');
  });

  it('is refused where the state is not the one that was sent, that being another tab’s dance', async () => {
    const browser = aBrowser();
    const request = await asking(browser);

    await expect(
      completeAuthorisation(THE_INSTANCE, returned(request, { state: 'another' }), browser, anInstance().send, AUTHORISED_AT), // prettier-ignore
    ).rejects.toThrow(/state/i);
  });

  it.each([
    ['nothing at all, a code arriving at a tab that sent none', undefined],
    ['something no reader can make sense of', 'authorising'],
    ['a request with no verifier in it', '{"state":"whatever","returnTo":"/"}'],
  ])('is refused where this tab holds %s', async (_case, pending) => {
    const browser = aBrowser();
    const back = new URL(`${RETURN_PATH}?code=an-authorisation-code&state=whatever`, ORIGIN);
    if (pending !== undefined) browser.tab.setItem(PENDING, pending);

    await expect(
      completeAuthorisation(THE_INSTANCE, back, browser, anInstance().send, AUTHORISED_AT),
    ).rejects.toThrow();
  });

  // The person at the authorisation screen said no. An answer rather than a fault: the page has to
  // say so and go back to its open form.
  it('reports a refusal the person made, naming what the instance said', async () => {
    const browser = aBrowser();
    const request = await asking(browser);
    const declined = returned(request, { error: 'access_denied' });
    declined.searchParams.delete('code');

    await expect(
      completeAuthorisation(THE_INSTANCE, declined, browser, anInstance().send, AUTHORISED_AT),
    ).rejects.toThrow(/access_denied/);
  });

  // A verifier is single use, and a code the instance already spent buys nothing on a second
  // attempt. Leaving the pending request behind is what would let a reload try one.
  it.each([
    ['one it completed', {}],
    ['one it refused', { state: 'another' }],
  ])('leaves no pending request behind, after %s', async (_case, over) => {
    const browser = aBrowser();
    const request = await asking(browser);

    await completeAuthorisation(THE_INSTANCE, returned(request, over), browser, anInstance().send, AUTHORISED_AT).catch(
      () => undefined,
    );

    expect(browser.tab.holding()).not.toContain(PENDING);
  });

  it('fails when the instance refuses the exchange, saying what it answered', async () => {
    const browser = aBrowser();
    const request = await asking(browser);

    await expect(
      completeAuthorisation(THE_INSTANCE, returned(request), browser, anInstance({ token: { status: 401 } }).send, AUTHORISED_AT), // prettier-ignore
    ).rejects.toThrow('401');
  });

  // The registration form defaults `confidential` on, which is the wrong value for a browser, and
  // a public client that is one is answered `invalid_client`. Without the instance's own word for
  // it, the likeliest misconfiguration there is reads as a correct client failing for no reason.
  it('quotes what the instance refused it for, that being the failure nothing else reports', async () => {
    const browser = aBrowser();
    const request = await asking(browser);
    const refused = { status: 401, body: { error: 'invalid_client', error_description: 'Client failed' } };

    await expect(
      completeAuthorisation(THE_INSTANCE, returned(request), browser, anInstance({ token: refused }).send, AUTHORISED_AT), // prettier-ignore
    ).rejects.toThrow(/invalid_client.*Client failed/);
  });

  // A failure is rendered, so a message carrying either is a credential on the page.
  it('says so without quoting the code or the token, when the exchange is refused', async () => {
    const browser = aBrowser();
    const request = await asking(browser);
    const instance = anInstance({ token: { status: 401 } });

    const failure = await completeAuthorisation(THE_INSTANCE, returned(request), browser, instance.send, AUTHORISED_AT) //
      .then(() => '', String);

    expect(failure).not.toContain('an-authorisation-code');
    expect(failure).not.toContain('an-access-token');
  });

  it.each([
    ['a token answer with no token in it', { token: { body: { expires_in: LIFETIME_SECONDS } } }],
    ['one that never says when it expires', { token: { body: { access_token: 'a-token' } } }],
  ])('fails on %s, rather than signing in as nobody', async (_case, answering) => {
    const browser = aBrowser();
    const request = await asking(browser);

    await expect(
      completeAuthorisation(THE_INSTANCE, returned(request), browser, anInstance(answering).send, AUTHORISED_AT),
    ).rejects.toThrow();
    expect(authorisationIn(browser.jar, AUTHORISED_AT)).toBeUndefined();
  });
});

const AUTHORISED = { accessToken: 'an-access-token', expiresAt: AUTHORISED_AT + LIFETIME_SECONDS * 1000 };

// A cookie is attacker-writable, so a page that read the username out of one would hand somebody's
// private figures to whoever wrote it. The token is self-proving: the instance says whose it is.
describe('who an authorisation belongs to', () => {
  it('is whoever the instance answers for it, asked as a bearer token', async () => {
    const instance = anInstance();

    const viewer = await whoHolds(THE_INSTANCE, AUTHORISED, instance.send);

    expect(userAsked(instance)?.url).toBe(`${THE_INSTANCE.instanceUrl}/api/v4/user`);
    expect(userAsked(instance)?.headers.Authorization).toBe('Bearer an-access-token');
    expect(viewer).toEqual({
      id: 42,
      username: 'rebased-reviewer',
      name: 'A Reviewer',
      avatarUrl: 'https://gitlab.example.com/uploads/-/system/user/avatar/42/avatar.png',
    });
  });

  it('carries no avatar where the account has none, rather than an empty address', async () => {
    const instance = anInstance({ user: { body: { id: 42, username: 'rebased-reviewer', name: 'A Reviewer' } } });

    expect((await whoHolds(THE_INSTANCE, AUTHORISED, instance.send)).avatarUrl).toBeNull();
  });

  it.each([
    ['refuses to say', { user: { status: 403 } }],
    ['answers with no username', { user: { body: { id: 42, name: 'A Reviewer' } } }],
    // The id is what a report's subject is matched against, and a viewer without one would be
    // matched on their username instead — which is the thing a username can stop meaning.
    ['answers with no id', { user: { body: { username: 'rebased-reviewer', name: 'A Reviewer' } } }],
  ])('is nobody, loudly, where the instance %s', async (_case, answering) => {
    await expect(whoHolds(THE_INSTANCE, AUTHORISED, anInstance(answering).send)).rejects.toThrow();
  });
});

// A token dropped locally is one the instance answers for until its lifetime runs out, which can be
// two hours of a credential nobody meant to leave live.
describe('an authorisation given back', () => {
  it('is revoked at the instance, named by the application that was granted it', async () => {
    const instance = anInstance();

    await revokeAuthorisation(THE_INSTANCE, AUTHORISED, instance.send);
    const given = revokeAsked(instance);
    const form = formIn(given?.body ?? '');

    expect(given?.method).toBe('POST');
    expect(form.get('token')).toBe('an-access-token');
    expect(form.get('client_id')).toBe(THE_INSTANCE.clientId);
    // A public client has none, and the endpoint takes a public client's word for which it is.
    expect(form.get('client_secret')).toBeNull();
  });

  // Signing out is also what takes the page somewhere else — the page is rendered off who is
  // looking, so it is fetched again as nobody — and a browser drops an ordinary request in flight
  // when it navigates. That would leave the token live for the rest of its lifetime, which is the
  // one outcome this request exists to prevent.
  it('outlives the page it was sent from, that being what signing out does to the page', async () => {
    const instance = anInstance();

    await revokeAuthorisation(THE_INSTANCE, AUTHORISED, instance.send);
    // The instance is asked this on a page that is staying, so the pin is a request without it.
    await whoHolds(THE_INSTANCE, AUTHORISED, instance.send);

    expect(revokeAsked(instance)?.keepalive).toBe(true);
    expect(userAsked(instance)?.keepalive).toBe(false);
  });

  // Signing out is the browser's decision. Whatever the instance says about it, the cookie goes.
  it.each([
    ['refuses', anInstance({ revoke: { status: 401 } })],
    ['cannot be reached at all', { send: () => Promise.reject(new Error('offline')) } as never],
  ])('is given back without failing where the instance %s', async (_case, instance) => {
    await expect(revokeAuthorisation(THE_INSTANCE, AUTHORISED, instance.send)).resolves.toBeUndefined();
  });
});

// A browser on a plain navigation sends a cookie and nothing else, so a page is rendered off one.
// A sender is not a navigation: it presents the credential, and this is the one way one travels.
describe('a credential a request presents', () => {
  it('is carried in the header the instance itself reads one from', () => {
    expect(presenting(AUTHORISED)).toEqual({ Authorization: 'Bearer an-access-token' });
  });

  it('is read back off that header, so what a sender presents is what `whoHolds` is asked about', () => {
    expect(credentialPresented('Bearer an-access-token')).toEqual({ accessToken: 'an-access-token' });
  });

  it.each([
    ['a header no request carried', null],
    ['an empty one', ''],
    ['a scheme with no credential after it', 'Bearer'],
    ['a scheme with only space after it', 'Bearer   '],
    ['another scheme entirely', 'Basic an-access-token'],
    // Doorkeeper reads a bearer header alone, so a token sent the way the fork path sends one is a
    // token this service would ask the instance about and the instance would refuse.
    ['the header the fork path’s token travels in', 'PRIVATE-TOKEN an-access-token'],
  ])('is nobody’s where the request carried %s', (_case, header) => {
    expect(credentialPresented(header)).toBeUndefined();
  });
});

describe('a failure of the dance', () => {
  it.each([
    ['an error’s message', new Error('GitLab answered 401'), 'GitLab answered 401'],
    ['whatever was thrown, where it was not one', 'no instance', 'no instance'],
  ])('is shown to a person as %s', (_case, cause, expected) => {
    expect(failureIn(cause)).toBe(expected);
  });
});
