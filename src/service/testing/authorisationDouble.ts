import type { Application, Authorisation } from '../authorising/authorisation';

export const THE_INSTANCE: Application = {
  instanceUrl: 'https://gitlab.example.com',
  clientId: 'an-application-id',
};

/** What a hosted instance issues, in seconds. */
export const LIFETIME_SECONDS = 7200;

/** The floor an administrator can set the lifetime to. */
export const SHORTEST_LIFETIME_SECONDS = 300;

export const aGatherGrant = (now: number = Date.now()): Authorisation => ({
  accessToken: 'an-access-token',
  expiresAt: now + LIFETIME_SECONDS * 1000,
});

const A_TOKEN = {
  access_token: 'an-access-token',
  token_type: 'Bearer',
  expires_in: LIFETIME_SECONDS,
  refresh_token: 'a-refresh-token',
  scope: 'read_user',
  created_at: 1_800_000_000,
};

export const A_USER = {
  id: 42,
  username: 'rebased-reviewer',
  name: 'A Reviewer',
  avatar_url: 'https://gitlab.example.com/uploads/-/system/user/avatar/42/avatar.png',
  web_url: 'https://gitlab.example.com/rebased-reviewer',
  created_at: '2019-03-04T05:06:07.000Z',
};

/** Doorkeeper's `/oauth/token/info`, which GitLab answers with each field under its deprecated alias too. */
export const TOKEN_INFO = {
  resource_owner_id: A_USER.id,
  scope: ['read_user'],
  scopes: ['read_user'],
  expires_in: LIFETIME_SECONDS,
  expires_in_seconds: LIFETIME_SECONDS,
  application: { uid: THE_INSTANCE.clientId },
  created_at: 1_800_000_000,
};

const NOT_AN_OAUTH_TOKEN: Answer = {
  status: 401,
  body: { error: 'invalid_token', error_description: 'The access token is invalid' },
};

export const A_PERSONAL_ACCESS_TOKEN: Answering = { tokenInfo: NOT_AN_OAUTH_TOKEN };

export const ANOTHER_APPLICATIONS: Answering = {
  tokenInfo: { body: { ...TOKEN_INFO, application: { uid: 'another-application-id' } } },
};

export interface Sent {
  readonly url: string;
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly body: string;
  readonly keepalive: boolean;
}

interface Answer {
  readonly status?: number;
  readonly body?: unknown;
}

export interface Instance {
  readonly sent: Sent[];
  readonly send: typeof fetch;
}

export interface Answering {
  readonly token?: Answer;
  readonly tokenInfo?: Answer;
  readonly user?: Answer;
  readonly revoke?: Answer;
}

const TOKEN_ENDPOINT = '/oauth/token';
const TOKEN_INFO_ENDPOINT = '/oauth/token/info';
const REVOKE_ENDPOINT = '/oauth/revoke';

const answerTo = (url: string, answering: Answering): Answer => {
  if (url.endsWith(REVOKE_ENDPOINT)) return { body: {}, ...answering.revoke };
  if (url.endsWith(TOKEN_INFO_ENDPOINT)) return { body: TOKEN_INFO, ...answering.tokenInfo };
  if (url.endsWith(TOKEN_ENDPOINT)) return { body: A_TOKEN, ...answering.token };
  return { body: A_USER, ...answering.user };
};

export const anInstance = (answering: Answering = {}): Instance => {
  const sent: Sent[] = [];

  const send: typeof fetch = async (input, init) => {
    const url = String(input);
    const answer = answerTo(url, answering);

    sent.push({
      url,
      method: init?.method ?? 'GET',
      headers: { ...(init?.headers as Record<string, string> | undefined) },
      body: String(init?.body ?? ''),
      keepalive: init?.keepalive === true,
    });

    return new Response(JSON.stringify(answer.body ?? {}), {
      status: answer.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  return { sent, send };
};

export const tokenAsked = ({ sent }: Instance): Sent | undefined =>
  sent.find(({ url }) => url.endsWith(TOKEN_ENDPOINT));

export const tokenInfoAsked = ({ sent }: Instance): Sent | undefined =>
  sent.find(({ url }) => url.endsWith(TOKEN_INFO_ENDPOINT));

export const revokeAsked = ({ sent }: Instance): Sent | undefined =>
  sent.find(({ url }) => url.endsWith(REVOKE_ENDPOINT));

export const userAsked = ({ sent }: Instance): Sent | undefined => sent.find(({ url }) => url.includes('/api/v4/user'));
