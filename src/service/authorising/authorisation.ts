import { z } from 'zod';
import { instanceAvatarUrl } from '~/shared/handleAvatarUrl';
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
  readonly joinedAt: string;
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
const TOKEN_INFO = '/oauth/token/info';
const USER = '/api/v4/user';
const PERSONAL_TOKEN = '/api/v4/personal_access_tokens/self';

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
  created_at: z.string(),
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

/** A browser reads `/\elsewhere`, and a path that normalises to `//elsewhere`, as another origin. */
export const aPathHere = (returnTo: string, origin: string): string => {
  try {
    const resolved = new URL(returnTo, origin);
    const here = resolved.origin === origin && !resolved.pathname.startsWith('//');

    return here ? `${resolved.pathname}${resolved.search}` : '/';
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

export interface Taking {
  readonly personalAccessTokens: boolean;
}

export const ISSUED_HERE: Taking = { personalAccessTokens: false };

export const rememberedBy = ({ accessToken }: Credential, taking: Taking): string =>
  `${taking.personalAccessTokens} ${accessToken}`;

export interface Vouched {
  readonly viewer: Viewer;
  /** What the instance says the token has left, or `null` where it says it never expires. */
  readonly secondsLeft: number | null;
}

type Described =
  | { readonly kind: 'application'; readonly scopes: readonly string[]; readonly secondsLeft: number | null }
  | { readonly kind: 'personal'; readonly scopes: readonly string[]; readonly owner: number };

/** Doorkeeper declines a token it did not issue, and GitLab one that is not a personal access token. */
const DECLINED = new Set([400, 401, 403]);

/** Doorkeeper names a token's application as `{ uid: null }` where it has none. */
const tokenInfoSchema = z.object({
  scope: z.array(z.string()),
  expires_in: z.number().int().nullable(),
  application: z.object({ uid: z.string().nullable() }),
});

const personalTokenSchema = z.object({
  scopes: z.array(z.string()),
  user_id: z.number().int().positive(),
});

const described = async (
  application: Application,
  credential: Credential,
  send: typeof fetch,
  taking: Taking,
): Promise<Described> => {
  const headers = presenting(credential);
  const info = await send(`${application.instanceUrl}${TOKEN_INFO}`, { headers });

  if (!DECLINED.has(info.status)) {
    const read = tokenInfoSchema.parse(await answered(info, 'what the token is'));

    if (read.application.uid !== application.clientId) {
      throw new Error('That token was issued to another application than this one');
    }
    return { kind: 'application', scopes: read.scope, secondsLeft: read.expires_in };
  }
  if (!taking.personalAccessTokens) {
    throw new Error('That token was issued to no application, and a personal access token is not taken here');
  }

  const self = personalTokenSchema.parse(
    await answered(await send(`${application.instanceUrl}${PERSONAL_TOKEN}`, { headers }), 'what the token is'),
  );

  return { kind: 'personal', scopes: self.scopes, owner: self.user_id };
};

const account = async (application: Application, credential: Credential, send: typeof fetch): Promise<Viewer> => {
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
    avatarUrl: instanceAvatarUrl(who.avatar_url ?? null, application.instanceUrl),
    webUrl: who.web_url ?? null,
    joinedAt: who.created_at,
  };
};

export const whoHolds = async (
  application: Application,
  credential: Credential,
  send: typeof fetch = fetch,
  taking: Taking = ISSUED_HERE,
): Promise<Vouched> => {
  const [token, viewer] = await Promise.all([
    described(application, credential, send, taking),
    account(application, credential, send),
  ]);

  if (token.kind === 'personal' && token.owner !== viewer.id) {
    throw new Error('That personal access token is not the account’s it signs in as');
  }
  if (!token.scopes.includes(GRANT)) throw new Error(`That token was not granted ${GRANT}`);

  return { viewer, secondsLeft: token.kind === 'application' ? token.secondsLeft : null };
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
