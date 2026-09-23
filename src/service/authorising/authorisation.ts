import { z } from 'zod';
import { type Browser, heldIn, holdAuthorisation } from './browser';

/** The application a browser authorises against: registered on one instance, and public. */
export interface Application {
  readonly instanceUrl: string;
  /** Public by design. A browser cannot hold a secret, and a client that sends one is refused. */
  readonly clientId: string;
}

export interface Credential {
  readonly accessToken: string;
}

/** What a browser may read with, and until when: a credential this service watched being issued. */
export interface Authorisation extends Credential {
  /** An instance's token lifetime is an administrator's setting: read off the `expires_in` that arrived. */
  readonly expiresAt: number;
}

/** Read back rather than trusted: anything running on a page can write where one is kept. */
export const authorisationSchema = z.object({
  accessToken: z.string().min(1),
  expiresAt: z.number(),
});

/** Who an authorisation belongs to, as against the subject the page is about. */
export interface Viewer {
  readonly id: number;
  readonly username: string;
  readonly name: string;
  readonly avatarUrl: string | null;
  readonly webUrl: string | null;
}

/** GitLab offers nothing narrower than this for a report of somebody's own work. */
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
  web_url: z.string().nullish(),
});

/** GitLab answers a public client left confidential — the registration default — with `invalid_client`. */
const refusalSchema = z.object({ error: z.string(), error_description: z.string().optional() });

export interface Authorised {
  readonly authorisation: Authorisation;
  /** The page the browser was on when it asked, as a path on this origin. */
  readonly returnTo: string;
}

const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

const secret = (): string => base64url(crypto.getRandomValues(new Uint8Array(SECRET_BYTES)));

const challengeFor = async (verifier: string): Promise<string> =>
  base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));

/** A browser reads `/\elsewhere` as `//elsewhere`, and both as an origin, so this resolves rather than matches. */
export const aPathHere = (returnTo: string, origin: string): string => {
  try {
    const resolved = new URL(returnTo, origin);

    return resolved.origin === origin ? `${resolved.pathname}${resolved.search}` : '/';
  } catch {
    return '/';
  }
};

export const beginAuthorisation = async (
  application: Application,
  from: { readonly origin: string; readonly returnTo: string },
  browser: Browser,
): Promise<string> => {
  const pending = { verifier: secret(), state: secret(), returnTo: from.returnTo };
  // A GitLab instance can be served from under a path, which resolving an absolute endpoint would drop.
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
  if (!pending.success || code === null)
    throw new Error('This tab asked for no authorisation, so it has none to finish');
  if (returned.searchParams.get('state') !== pending.data.state)
    throw new Error('That authorisation answers another tab: the state is not the one this one sent');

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

  holdAuthorisation(browser.tab, authorisation);
  return { authorisation, returnTo: aPathHere(pending.data.returnTo, returned.origin) };
};

/** A bearer scheme and a credential after it, which is every authorisation a request can present. */
const PRESENTED = /^Bearer[ \t]+(\S+)$/;

/** Doorkeeper reads a bearer header alone, and refuses the `PRIVATE-TOKEN` the fork path sends. */
export const presenting = ({ accessToken }: Credential): Record<string, string> => ({
  Authorization: `Bearer ${accessToken}`,
});

export const credentialPresented = (header: string | null): Credential | undefined => {
  const accessToken = PRESENTED.exec(header?.trim() ?? '')?.[1];

  return accessToken === undefined ? undefined : { accessToken };
};

export const sameCredential = (one: Credential, other: Credential): boolean => one.accessToken === other.accessToken;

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

  return {
    id: who.id,
    username: who.username,
    name: who.name,
    avatarUrl: who.avatar_url ?? null,
    webUrl: who.web_url ?? null,
  };
};

/** `keepalive`, because a browser drops an ordinary request in flight when it navigates. */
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
