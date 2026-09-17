import { z } from 'zod';
import { type Browser, heldIn, holdAuthorisation } from './browser';

/** The application a browser authorises against: registered on one instance, and public. */
export interface Application {
  readonly instanceUrl: string;
  /** Public by design. A browser cannot hold a secret, and a client that sends one is refused. */
  readonly clientId: string;
}

/**
 * What something may read with. Not who it belongs to: that is the instance's answer, and asking it
 * is `whoHolds`. A sender presents one and nothing else — there is no lifetime with it, because
 * nothing but the instance issued it and nothing but the instance can say it has run out.
 */
export interface Credential {
  readonly accessToken: string;
}

/** What a browser may read with, and until when: a credential this service watched being issued. */
export interface Authorisation extends Credential {
  /**
   * In milliseconds since the epoch, off the `expires_in` that arrived rather than assumed: the
   * lifetime is an administrator's setting, and nothing says which it is until a token carries it.
   */
  readonly expiresAt: number;
}

/** Who an authorisation belongs to, as against the subject the page is about. */
export interface Viewer {
  /**
   * The account, which is what a report's subject is matched against: a username can be released
   * and re-registered, so two people can hold one and neither is the other.
   */
  readonly id: number;
  readonly username: string;
  readonly name: string;
  readonly avatarUrl: string | null;
}

/**
 * Read access to everything the signed-in person can see. Broader than the fine-grained token the
 * fork path uses, and GitLab offers nothing narrower for a report of somebody's own work. Named
 * once, so widening it is a one-line change to a file `CODEOWNERS` has a reviewer for.
 */
export const GRANT = 'read_api';

/** A non-Error reaches a catch, and what a person is shown of a failure comes from one place. */
export const failureIn = (cause: unknown): string => (cause instanceof Error ? cause.message : String(cause));

/** Where the instance sends a browser back to. A registered application names it exactly, so it is fixed. */
export const RETURN_PATH = '/authorised';

/** Where somebody who knows no username arrives, and so where signing in is usually started. */
export const LANDING_PATH = '/';

const AUTHORIZE = '/oauth/authorize';
const TOKEN = '/oauth/token';
const REVOKE = '/oauth/revoke';
const USER = '/api/v4/user';

/** 32 bytes as base64url is 43 characters, the upper end of what RFC 7636 allows a verifier. */
const SECRET_BYTES = 32;

/**
 * In the tab and not the cookie: the verifier is what proves the code, and a secret the browser
 * sends to the server on every request for the length of the flow is a secret for no reason.
 */
const PENDING = 'rebased.authorising';

/** What the tab has to still have when the browser comes back, the redirect being a fresh document. */
const pendingSchema = z.object({
  verifier: z.string().min(1),
  state: z.string().min(1),
  returnTo: z.string(),
});

/** A public client is not authenticated at the token endpoint at all, which is what PKCE replaces. */
const tokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
});

const userSchema = z.object({
  id: z.number().int().positive(),
  username: z.string().min(1),
  name: z.string(),
  avatar_url: z.string().nullish(),
});

/**
 * What the instance said it refused for. Quoted because the likeliest refusal is one nothing else
 * reports: an application left confidential — the flag the registration form defaults on, and the
 * wrong value for a browser — is answered `invalid_client`, which reads as a correct client
 * failing for no reason. Neither the code nor the token is in it, and a failure here is rendered.
 */
const refusalSchema = z.object({ error: z.string(), error_description: z.string().optional() });

export interface Authorised {
  readonly authorisation: Authorisation;
  /** The page the browser was on when it asked, as a path on this origin. */
  readonly returnTo: string;
}

const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''); // prettier-ignore

const secret = (): string => base64url(crypto.getRandomValues(new Uint8Array(SECRET_BYTES)));

const challengeFor = async (verifier: string): Promise<string> =>
  base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));

/**
 * Where to send the browser once it is signed in. What the tab held is attacker-writable, so this
 * is resolved rather than matched: a browser reads `/\elsewhere` as `//elsewhere` and both of them
 * as an origin, and what the string resolves to is the only reading that decides where it goes.
 */
const aPathHere = (returnTo: string, origin: string): string => {
  try {
    const resolved = new URL(returnTo, origin);

    return resolved.origin === origin ? `${resolved.pathname}${resolved.search}` : '/';
  } catch {
    return '/';
  }
};

/**
 * Where to send the browser to authorise, the tab keeping what it will have to prove that with.
 * Nothing about offline access is asked for, so the instance issues no refresh token to keep.
 */
export const beginAuthorisation = async (
  application: Application,
  from: { readonly origin: string; readonly returnTo: string },
  browser: Browser,
): Promise<string> => {
  const pending = { verifier: secret(), state: secret(), returnTo: from.returnTo };
  // Appended rather than resolved: an instance can be served from under a path, and resolving an
  // absolute endpoint against that address would drop it.
  const request = new URL(`${application.instanceUrl}${AUTHORIZE}`);

  browser.tab.setItem(PENDING, JSON.stringify(pending));
  request.search = new URLSearchParams({
    client_id: application.clientId,
    redirect_uri: new URL(RETURN_PATH, from.origin).href,
    response_type: 'code',
    state: pending.state,
    scope: GRANT,
    code_challenge: await challengeFor(pending.verifier),
    code_challenge_method: 'S256',
  }).toString();

  return request.href;
};

const refusalIn = async (response: Response): Promise<string> => {
  const read = refusalSchema.safeParse(await response.json().catch(() => undefined));

  if (!read.success) return '';
  return `: ${[read.data.error, read.data.error_description].filter(Boolean).join(' — ')}`;
};

const answered = async (response: Response, what: string): Promise<unknown> => {
  if (response.ok) return response.json();
  throw new Error(`GitLab answered ${response.status} to the request for ${what}${await refusalIn(response)}`);
};

const form = (fields: Record<string, string>): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(fields).toString(),
});

/**
 * The authorisation the code in that address stands for, left in the cookie. A single pass: the
 * verifier is spent whichever way this goes, so the pending request is dropped before anything can
 * fail on it and a reload of this page asks nothing of the instance a second time.
 */
export const completeAuthorisation = async (
  application: Application,
  returned: URL,
  browser: Browser,
  send: typeof fetch = fetch,
  now: number = Date.now(),
): Promise<Authorised> => {
  const pending = pendingSchema.safeParse(heldIn(browser.tab, PENDING));
  browser.tab.removeItem(PENDING);

  const refused = returned.searchParams.get('error');
  if (refused !== null) throw new Error(`GitLab did not authorise this session: ${refused}`);

  const code = returned.searchParams.get('code');
  if (!pending.success || code === null) throw new Error('This tab asked for no authorisation, so it has none to finish'); // prettier-ignore
  if (returned.searchParams.get('state') !== pending.data.state) throw new Error('That authorisation answers another tab: the state is not the one this one sent'); // prettier-ignore

  const token = tokenSchema.parse(
    await answered(
      await send(
        `${application.instanceUrl}${TOKEN}`,
        form({
          grant_type: 'authorization_code',
          client_id: application.clientId,
          code,
          code_verifier: pending.data.verifier,
          redirect_uri: new URL(RETURN_PATH, returned.origin).href,
        }),
      ),
      'an access token',
    ),
  );

  const authorisation: Authorisation = {
    accessToken: token.access_token,
    expiresAt: now + token.expires_in * 1000,
  };

  holdAuthorisation(browser.jar, authorisation, now);
  return { authorisation, returnTo: aPathHere(pending.data.returnTo, returned.origin) };
};

/** A bearer scheme and a credential after it, which is every authorisation a request can present. */
const PRESENTED = /^Bearer[ \t]+(\S+)$/;

/**
 * The one way a credential travels here, named once. Doorkeeper reads a bearer header alone, so a
 * credential sent the way the fork path sends its token is one the instance refuses.
 */
export const presenting = ({ accessToken }: Credential): Record<string, string> => ({
  Authorization: `Bearer ${accessToken}`,
});

/**
 * The credential a request presented, or none. What is presented is a string until the instance is
 * asked about it: this says a request carried one, never that it is still good for anything.
 */
export const credentialPresented = (header: string | null): Credential | undefined => {
  const accessToken = PRESENTED.exec(header?.trim() ?? '')?.[1];

  return accessToken === undefined ? undefined : { accessToken };
};

/** Who the instance says the credential belongs to, which is the only answer to that worth having. */
export const whoHolds = async (
  application: Application,
  credential: Credential,
  send: typeof fetch = fetch,
): Promise<Viewer> => {
  const who = userSchema.parse(
    await answered(
      await send(`${application.instanceUrl}${USER}`, { headers: presenting(credential) }),
      'the account it is for',
    ),
  );

  return { id: who.id, username: who.username, name: who.name, avatarUrl: who.avatar_url ?? null };
};

/**
 * Handed back to the instance, so signing out ends the authorisation rather than only forgetting
 * it: a token dropped locally is one the instance answers for until its lifetime runs out. Never
 * fails — whatever the instance says, the browser is signing out, and the cookie is what makes
 * that true here.
 *
 * `keepalive`, because signing out is also what takes the page somewhere else: the page a reader is
 * on is rendered off who is looking, so it is fetched again as nobody, and a browser drops an
 * ordinary request in flight when it navigates. Nothing waits for this answer, so nothing else can.
 */
export const revokeAuthorisation = async (
  application: Application,
  authorisation: Authorisation,
  send: typeof fetch = fetch,
): Promise<void> => {
  await send(`${application.instanceUrl}${REVOKE}`, {
    ...form({ client_id: application.clientId, token: authorisation.accessToken }),
    keepalive: true,
  }).catch(() => undefined);
};
