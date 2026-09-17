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

/**
 * A refresh token among them, because GitLab answers with one whether or not a client asked for
 * offline access. A rule and a case both turn on nothing here keeping it.
 */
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

const TOKEN_ENDPOINT = '/oauth/token';
const REVOKE_ENDPOINT = '/oauth/revoke';

export const anInstance = (answering: { token?: Answer; user?: Answer; revoke?: Answer } = {}): Instance => {
  const sent: Sent[] = [];

  const send: typeof fetch = async (input, init) => {
    const url = String(input);
    const revoking = url.includes(REVOKE_ENDPOINT);
    const exchanging = url.includes(TOKEN_ENDPOINT);
    const answer = (revoking ? answering.revoke : exchanging ? answering.token : answering.user) ?? {};

    sent.push({
      url,
      method: init?.method ?? 'GET',
      headers: { ...(init?.headers as Record<string, string> | undefined) },
      body: String(init?.body ?? ''),
      keepalive: init?.keepalive === true,
    });

    return new Response(JSON.stringify(answer.body ?? (revoking ? {} : exchanging ? A_TOKEN : A_USER)), {
      status: answer.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  return { sent, send };
};

export const tokenAsked = ({ sent }: Instance): Sent | undefined => sent.find(({ url }) => url.endsWith(TOKEN_ENDPOINT)); // prettier-ignore

export const revokeAsked = ({ sent }: Instance): Sent | undefined => sent.find(({ url }) => url.endsWith(REVOKE_ENDPOINT)); // prettier-ignore

export const userAsked = ({ sent }: Instance): Sent | undefined => sent.find(({ url }) => url.includes('/api/v4/user')); // prettier-ignore
