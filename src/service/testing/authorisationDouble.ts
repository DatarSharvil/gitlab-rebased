import type { Application } from '../authorising/authorisation';

/** Neither a real instance nor a registered application: the dance is asserted over, not run. */
export const THE_INSTANCE: Application = {
  instanceUrl: 'https://gitlab.example.com',
  clientId: 'an-application-id',
};

/** What a hosted instance issues, in seconds. */
export const LIFETIME_SECONDS = 7200;

/** The floor an administrator can set the lifetime to, which expires while a page is still open. */
export const SHORTEST_LIFETIME_SECONDS = 300;

const A_TOKEN = {
  access_token: 'an-access-token',
  token_type: 'Bearer',
  expires_in: LIFETIME_SECONDS,
  refresh_token: 'a-refresh-token',
  scope: 'read_api',
  created_at: 1_800_000_000,
};

const A_USER = {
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
  scope: ['read_api'],
  scopes: ['read_api'],
  expires_in: LIFETIME_SECONDS,
  expires_in_seconds: LIFETIME_SECONDS,
  application: { uid: THE_INSTANCE.clientId },
  created_at: 1_800_000_000,
};

/** What `/personal_access_tokens/self` answers for a legacy personal access token. */
export const PERSONAL_ACCESS_TOKEN = {
  id: 9,
  name: 'gitlab-rebased',
  revoked: false,
  created_at: '2027-01-01T00:00:00.000Z',
  scopes: ['read_api'],
  user_id: A_USER.id,
  last_used_at: null,
  active: true,
  expires_at: '2027-12-31',
};

const NOT_A_PERSONAL_ACCESS_TOKEN: Answer = {
  status: 400,
  body: { error: 'This endpoint requires token type to be a personal access token' },
};

const NOT_AN_OAUTH_TOKEN: Answer = {
  status: 401,
  body: { error: 'invalid_token', error_description: 'The access token is invalid' },
};

export const personalToken = (self: Partial<typeof PERSONAL_ACCESS_TOKEN> = {}): Answering => ({
  tokenInfo: NOT_AN_OAUTH_TOKEN,
  self: { body: { ...PERSONAL_ACCESS_TOKEN, ...self } },
});

export const ANOTHER_APPLICATIONS: Answering = {
  tokenInfo: { body: { ...TOKEN_INFO, application: { uid: 'another-application-id' } } },
};

/** What one request reached the instance with, which is the half of the dance a client answers for. */
export interface Sent {
  readonly url: string;
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly body: string;
  /** Whether it survives the page going away, which one of these is sent as the page does. */
  readonly keepalive: boolean;
}

/** How one endpoint answers, where a case is about an answer the client has to cope with. */
export interface Answer {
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
  readonly self?: Answer;
  readonly user?: Answer;
  readonly revoke?: Answer;
}

const TOKEN_ENDPOINT = '/oauth/token';
const TOKEN_INFO_ENDPOINT = '/oauth/token/info';
const SELF_ENDPOINT = '/api/v4/personal_access_tokens/self';
const REVOKE_ENDPOINT = '/oauth/revoke';

const answerTo = (url: string, answering: Answering): Answer => {
  if (url.endsWith(REVOKE_ENDPOINT)) return { body: {}, ...answering.revoke };
  if (url.endsWith(TOKEN_INFO_ENDPOINT)) return { body: TOKEN_INFO, ...answering.tokenInfo };
  if (url.endsWith(TOKEN_ENDPOINT)) return { body: A_TOKEN, ...answering.token };
  if (url.endsWith(SELF_ENDPOINT)) return answering.self ?? NOT_A_PERSONAL_ACCESS_TOKEN;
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

export const selfAsked = ({ sent }: Instance): Sent | undefined => sent.find(({ url }) => url.endsWith(SELF_ENDPOINT));

export const revokeAsked = ({ sent }: Instance): Sent | undefined =>
  sent.find(({ url }) => url.endsWith(REVOKE_ENDPOINT));

export const userAsked = ({ sent }: Instance): Sent | undefined => sent.find(({ url }) => url.includes('/api/v4/user'));
