import { describe, expect, it } from 'vitest';
import {
  A_PERSONAL_ACCESS_TOKEN,
  ANOTHER_APPLICATIONS,
  anInstance,
  LIFETIME_SECONDS,
  revokeAsked,
  SHORTEST_LIFETIME_SECONDS,
  THE_INSTANCE,
  TOKEN_INFO,
  tokenAsked,
  tokenInfoAsked,
  userAsked,
} from '../testing/authorisationDouble';
import { aBrowser, type HeldBrowser } from '../testing/browserDouble';
import {
  aPathHere,
  beginAuthorisation,
  completeAuthorisation,
  credentialPresented,
  failureIn,
  GATHER_SCOPE,
  type Purpose,
  RETURN_PATH,
  revokeAuthorisation,
  SIGN_IN_SCOPE,
  whoHolds,
} from './authorisation';
import { authorisationIn } from './browser';

const ORIGIN = 'https://rebased.example.org';
const REPORT = '/rebased-reviewer/2026';
const AUTHORISED_AT = Date.parse('2027-01-02T03:04:05.000Z');

const PENDING = 'rebased.authorising';

const asking = async (browser: HeldBrowser, returnTo = REPORT, purpose: Purpose = 'sign-in'): Promise<URL> =>
  new URL(await beginAuthorisation(THE_INSTANCE, purpose, { origin: ORIGIN, returnTo }, browser));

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
  btoa(
    String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))),
  )
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

const everythingIn = (browser: HeldBrowser): string =>
  browser.tab
    .holding()
    .map((key) => browser.tab.getItem(key))
    .join();

const pendingIn = (browser: HeldBrowser) => JSON.parse(browser.tab.getItem(PENDING) ?? '{}');

const verifierIn = (browser: HeldBrowser): string => pendingIn(browser).verifier;

describe('the authorisation a browser asks for', () => {
  it('is an authorisation code, proved by a challenge the instance cannot reverse', async () => {
    const request = await asking(aBrowser());

    expect(request.origin + request.pathname).toBe(`${THE_INSTANCE.instanceUrl}/oauth/authorize`);
    expect(request.searchParams.get('response_type')).toBe('code');
    expect(request.searchParams.get('client_id')).toBe(THE_INSTANCE.clientId);
    expect(request.searchParams.get('redirect_uri')).toBe(`${ORIGIN}${RETURN_PATH}`);
    // `plain` would put the verifier in the address bar.
    expect(request.searchParams.get('code_challenge_method')).toBe('S256');
  });

  it('proves it with the digest of the verifier it kept, which is the one it will send back', async () => {
    const browser = aBrowser();
    const request = await asking(browser);

    expect(verifierIn(browser)).toHaveLength(43);
    expect(request.searchParams.get('code_challenge')).toBe(await digestOf(verifierIn(browser)));
  });

  it('asks for `read_user` alone to sign in, and for no access while nobody is present', async () => {
    const request = await asking(aBrowser());

    expect(request.searchParams.get('scope')).toBe('read_user');
    expect(request.searchParams.get('access_type')).toBeNull();
  });

  it('asks for `read_api` to gather, and keeps that purpose for the tab to come back to', async () => {
    const browser = aBrowser();
    const request = await asking(browser, REPORT, 'gather');

    expect(request.searchParams.get('scope')).toBe('read_api');
    expect(pendingIn(browser).purpose).toBe('gather');
  });

  it('goes to the instance where it is served from, path and all', async () => {
    const under = { ...THE_INSTANCE, instanceUrl: 'https://example.com/gitlab' };
    const request = new URL(
      await beginAuthorisation(under, 'sign-in', { origin: ORIGIN, returnTo: REPORT }, aBrowser()),
    );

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

  it('holds a gather grant in the tab that asked for it until it expires, handing back nothing to sign in with', async () => {
    const browser = aBrowser();
    const request = await asking(browser, REPORT, 'gather');

    const { signInGrant } = await completeAuthorisation(THE_INSTANCE, returned(request), browser, anInstance().send, AUTHORISED_AT); // biome-ignore format: one call a line

    expect(signInGrant).toBeUndefined();
    expect(authorisationIn(browser.tab, AUTHORISED_AT)).toEqual({
      accessToken: 'an-access-token',
      expiresAt: AUTHORISED_AT + LIFETIME_SECONDS * 1000,
    });
  });

  it('keeps a sign-in token out of the tab, handing it back to open the session with', async () => {
    const browser = aBrowser();
    const request = await asking(browser);

    const { signInGrant } = await completeAuthorisation(THE_INSTANCE, returned(request), browser, anInstance().send, AUTHORISED_AT); // biome-ignore format: one call a line

    expect(signInGrant).toEqual({ accessToken: 'an-access-token', scope: SIGN_IN_SCOPE });
    expect(everythingIn(browser)).not.toContain('an-access-token');
  });

  it('keeps no refresh token, so nothing here can renew an authorisation', async () => {
    const browser = aBrowser();
    const request = await asking(browser);

    await completeAuthorisation(THE_INSTANCE, returned(request), browser, anInstance().send, AUTHORISED_AT);

    expect(everythingIn(browser)).not.toContain('refresh');
  });

  it('comes back to the page it was asked from', async () => {
    const browser = aBrowser();
    const request = await asking(browser);

    const { returnTo } = await completeAuthorisation(
      THE_INSTANCE,
      returned(request),
      browser,
      anInstance().send,
      AUTHORISED_AT,
    );

    expect(returnTo).toBe(REPORT);
  });

  it.each([
    ['an absolute address', 'https://phishing.example.net/rebased-reviewer/2026'],
    ['one no reader can resolve', 'https://'],
  ])('comes back to this origin and no other, where the tab held %s', async (_case, poisoned) => {
    const browser = aBrowser();
    const request = await asking(browser, poisoned);

    const { returnTo } = await completeAuthorisation(
      THE_INSTANCE,
      returned(request),
      browser,
      anInstance().send,
      AUTHORISED_AT,
    );

    expect(returnTo).toBe('/');
  });

  it('is refused where the state is not the one that was sent, that being another tab’s dance', async () => {
    const browser = aBrowser();
    const request = await asking(browser);

    await expect(
      completeAuthorisation(
        THE_INSTANCE,
        returned(request, { state: 'another' }),
        browser,
        anInstance().send,
        AUTHORISED_AT,
      ),
    ).rejects.toThrow(/state/i);
  });

  it.each([['nothing at all, a code arriving at a tab that sent none', undefined]])(
    'is refused where this tab holds %s',
    async (_case, pending) => {
      const browser = aBrowser();
      const back = new URL(`${RETURN_PATH}?code=an-authorisation-code&state=whatever`, ORIGIN);
      if (pending !== undefined) browser.tab.setItem(PENDING, pending);

      await expect(
        completeAuthorisation(THE_INSTANCE, back, browser, anInstance().send, AUTHORISED_AT),
      ).rejects.toThrow();
    },
  );

  it('reports a refusal the person made, naming what the instance said', async () => {
    const browser = aBrowser();
    const request = await asking(browser);
    const declined = returned(request, { error: 'access_denied' });
    declined.searchParams.delete('code');

    await expect(
      completeAuthorisation(THE_INSTANCE, declined, browser, anInstance().send, AUTHORISED_AT),
    ).rejects.toThrow(/access_denied/);
  });

  it.each([['one it refused', { state: 'another' }]])(
    'leaves no pending request behind, after %s',
    async (_case, over) => {
      const browser = aBrowser();
      const request = await asking(browser);

      await completeAuthorisation(
        THE_INSTANCE,
        returned(request, over),
        browser,
        anInstance().send,
        AUTHORISED_AT,
      ).catch(() => undefined);

      expect(browser.tab.holding()).not.toContain(PENDING);
    },
  );

  it('fails when the instance refuses the exchange, saying what it answered', async () => {
    const browser = aBrowser();
    const request = await asking(browser);

    await expect(
      completeAuthorisation(
        THE_INSTANCE,
        returned(request),
        browser,
        anInstance({ token: { status: 401 } }).send,
        AUTHORISED_AT,
      ),
    ).rejects.toThrow('401');
  });

  it('quotes what the instance refused it for, that being the failure nothing else reports', async () => {
    const browser = aBrowser();
    const request = await asking(browser);
    const refused = { status: 401, body: { error: 'invalid_client', error_description: 'Client failed' } };

    await expect(
      completeAuthorisation(
        THE_INSTANCE,
        returned(request),
        browser,
        anInstance({ token: refused }).send,
        AUTHORISED_AT,
      ),
    ).rejects.toThrow(/invalid_client.*Client failed/);
  });

  it('says so without quoting the code or the token, when the exchange is refused', async () => {
    const browser = aBrowser();
    const request = await asking(browser);
    const instance = anInstance({ token: { status: 401 } });

    const failure = await completeAuthorisation(
      THE_INSTANCE,
      returned(request),
      browser,
      instance.send,
      AUTHORISED_AT,
    ).then(() => '', String);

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
    expect(authorisationIn(browser.tab, AUTHORISED_AT)).toBeUndefined();
  });
});

const AN_ACCOUNT = { id: 42, username: 'rebased-reviewer', name: 'A Reviewer', created_at: '2019-03-04T05:06:07.000Z' };

const AUTHORISED = { accessToken: 'an-access-token', expiresAt: AUTHORISED_AT + LIFETIME_SECONDS * 1000 };

describe('who an authorisation belongs to', () => {
  it('is whoever the instance answers for it, asked as a bearer token', async () => {
    const instance = anInstance();

    const { viewer } = await whoHolds(THE_INSTANCE, AUTHORISED, instance.send);

    expect(userAsked(instance)?.url).toBe(`${THE_INSTANCE.instanceUrl}/api/v4/user`);
    expect(userAsked(instance)?.headers.Authorization).toBe('Bearer an-access-token');
    expect(viewer).toEqual({
      id: 42,
      username: 'rebased-reviewer',
      name: 'A Reviewer',
      avatarUrl: 'https://gitlab.example.com/uploads/-/system/user/avatar/42/avatar.png',
      webUrl: 'https://gitlab.example.com/rebased-reviewer',
      joinedAt: '2019-03-04T05:06:07.000Z',
    });
  });

  it('carries no avatar or profile where the account has neither, rather than an empty address', async () => {
    const instance = anInstance({ user: { body: { ...AN_ACCOUNT, avatar_url: null, web_url: undefined } } });
    const { viewer } = await whoHolds(THE_INSTANCE, AUTHORISED, instance.send);

    expect(viewer.avatarUrl).toBeNull();
    expect(viewer.webUrl).toBeNull();
  });

  it.each([
    ['at another origin', 'https://secure.gravatar.com/avatar/0123abcd?s=80&d=identicon', null],
    ['scheme-relative, at another origin', '//secure.gravatar.com/avatar/0123abcd', null],
    ['at a path on the instance', '/uploads/-/system/user/avatar/42/avatar.png', 'https://gitlab.example.com/uploads/-/system/user/avatar/42/avatar.png'], // biome-ignore format: one case a line
  ])('shows the viewer’s avatar only from the instance: one %s', async (_case, avatar_url, shown) => {
    const instance = anInstance({ user: { body: { ...AN_ACCOUNT, avatar_url } } });

    expect((await whoHolds(THE_INSTANCE, AUTHORISED, instance.send)).viewer.avatarUrl).toBe(shown);
  });

  it.each([
    ['refuses to say', { user: { status: 403 } }],
    ['answers with no date the account was created', { user: { body: { ...AN_ACCOUNT, created_at: undefined } } }],
  ])('is nobody, loudly, where the instance %s', async (_case, answering) => {
    await expect(whoHolds(THE_INSTANCE, AUTHORISED, anInstance(answering).send)).rejects.toThrow();
  });
});

describe('a token the service acts on', () => {
  it('is one the instance says it issued to this application, asked of Doorkeeper as a bearer token', async () => {
    const instance = anInstance();

    const { viewer } = await whoHolds(THE_INSTANCE, AUTHORISED, instance.send);

    expect(tokenInfoAsked(instance)?.url).toBe(`${THE_INSTANCE.instanceUrl}/oauth/token/info`);
    expect(tokenInfoAsked(instance)?.headers.Authorization).toBe('Bearer an-access-token');
    expect(viewer.id).toBe(42);
  });

  it.each([
    ['an OAuth token another application was issued', ANOTHER_APPLICATIONS],
    ['a personal access token, which Doorkeeper did not issue', A_PERSONAL_ACCESS_TOKEN],
  ])('refuses %s', async (_case, answering) => {
    await expect(whoHolds(THE_INSTANCE, AUTHORISED, anInstance(answering).send)).rejects.toThrow(/application/);
  });

  it.each([
    [GATHER_SCOPE, [GATHER_SCOPE]],
    ['api', ['api']],
    ['more besides', [SIGN_IN_SCOPE, GATHER_SCOPE]],
  ])('refuses a token granted %s, signing in taking `read_user` alone', async (_case, scope) => {
    const instance = anInstance({ tokenInfo: { body: { ...TOKEN_INFO, scope } } });

    await expect(whoHolds(THE_INSTANCE, AUTHORISED, instance.send)).rejects.toThrow(SIGN_IN_SCOPE);
  });

  it('has as long left as the instance says it has, which is what a session lasts', async () => {
    const instance = anInstance({ tokenInfo: { body: { ...TOKEN_INFO, expires_in: SHORTEST_LIFETIME_SECONDS } } });

    const { secondsLeft } = await whoHolds(THE_INSTANCE, AUTHORISED, instance.send);

    expect(secondsLeft).toBe(SHORTEST_LIFETIME_SECONDS);
  });
});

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

  it('outlives the page it was sent from, that being what signing out does to the page', async () => {
    const instance = anInstance();

    await revokeAuthorisation(THE_INSTANCE, AUTHORISED, instance.send);
    await whoHolds(THE_INSTANCE, AUTHORISED, instance.send);

    expect(revokeAsked(instance)?.keepalive).toBe(true);
    expect(userAsked(instance)?.keepalive).toBe(false);
  });

  it.each([['cannot be reached at all', { send: (() => Promise.reject(new Error('offline'))) as typeof fetch }]])(
    'is given back without failing where the instance %s',
    async (_case, instance) => {
      await expect(revokeAuthorisation(THE_INSTANCE, AUTHORISED, instance.send)).resolves.toBeUndefined();
    },
  );
});

describe('a credential a request presents', () => {
  it('is read back off that header, so what a sender presents is what `whoHolds` is asked about', () => {
    expect(credentialPresented('Bearer an-access-token')).toEqual({ accessToken: 'an-access-token' });
  });

  it.each([
    ['a header no request carried', null],
    ['a scheme with no credential after it', 'Bearer'],
    ['another scheme entirely', 'Basic an-access-token'],
  ])('is nobody’s where the request carried %s', (_case, header) => {
    expect(credentialPresented(header)).toBeUndefined();
  });
});

describe('a failure of the dance', () => {
  it.each([['whatever was thrown, where it was not one', 'no instance', 'no instance']])(
    'is shown to a person as %s',
    (_case, cause, expected) => {
      expect(failureIn(cause)).toBe(expected);
    },
  );
});

describe('a path a redirect names', () => {
  const ORIGIN = 'https://rebased.example.com';

  const back = (given: string): string => aPathHere(given, ORIGIN);

  it('is the path asked for', () => {
    expect(back('/dmeister93/2025')).toBe('/dmeister93/2025');
    expect(back('/gather?year=2025')).toBe('/gather?year=2025');
  });

  it.each([
    ['another site', 'https://example.com/'],
    ['another site on the scheme the browser is already on', '//example.com/'],
    ['another site behind a backslash, which a browser reads as a second slash', '/\\example.com'],
  ])('is the front page where %s was asked for, so a redirect cannot be aimed off this site', (_case, given) => {
    expect(back(given)).toBe('/');
  });

  it.each([['a dot segment', '/.//example.com']])(
    'confines a return path that normalises to another origin, behind %s',
    (_case, given) => {
      expect(back(given)).toBe('/');
    },
  );
});
