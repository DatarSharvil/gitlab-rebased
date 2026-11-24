import { createServer, type IncomingMessage } from 'node:http';
import { ApiRequestError } from '~/cli/run/request_failure';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '~/cli/testing/gitlab_double';
import { CALIBRATED_WORLD } from '~/cli/testing/world';
import { SIGN_IN_SCOPE } from '~/service/authorising/authorisation';
import { INSTANCE_PORT, instanceUrl, REVOKED_PATH, THE_APPLICATION, type Token, tokenIn } from './instance';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, private-token',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

const GRAPHQL = '/api/graphql';

const world = gitlabDouble(NOTHING_FOREIGN_IS_READABLE, { ...CALIBRATED_WORLD, instanceUrl: instanceUrl() });

const revoked: string[] = [];

const bodyOf = (request: IncomingMessage): Promise<string> =>
  new Promise((whole) => {
    let held = '';

    request.on('data', (chunk) => {
      held += String(chunk);
    });
    request.on('end', () => whole(held));
  });

interface Answer {
  readonly status: number;
  readonly body: unknown;
}

const refusal = (error: unknown): Answer => {
  if (!(error instanceof ApiRequestError)) return { status: 500, body: { message: String(error) } };

  // A GraphQL refusal is a 200 carrying errors, which is the shape the client reads them out of.
  const body = error.graphQLErrors.length > 0 ? { errors: error.graphQLErrors } : { message: error.message };

  return { status: error.status ?? 500, body };
};

const noDeadline = (): AbortSignal => new AbortController().signal;

const PACE_MS = 20;

const gathered = async (request: IncomingMessage, url: string, pathname: string): Promise<Answer> => {
  await new Promise((paced) => setTimeout(paced, PACE_MS));
  try {
    if (pathname !== GRAPHQL) return { status: 200, body: await world.rest(url, noDeadline()) };

    const asked = JSON.parse(await bodyOf(request));
    if (Array.isArray(asked)) {
      const answers = await world.envelope(asked, noDeadline());
      return { status: 200, body: answers.map((one) => ('data' in one ? one : { errors: one.error.graphQLErrors })) };
    }

    return { status: 200, body: { data: await world.gql(asked.query, asked.variables ?? {}, noDeadline()) } };
  } catch (error) {
    return refusal(error);
  }
};

/** Doorkeeper describes a token it issued, under each field's deprecated alias as well. */
const tokenInfo = ({ account, secondsLeft }: Token): Record<string, unknown> => ({
  resource_owner_id: account,
  scope: [SIGN_IN_SCOPE],
  scopes: [SIGN_IN_SCOPE],
  expires_in: secondsLeft,
  expires_in_seconds: secondsLeft,
  application: { uid: THE_APPLICATION },
  created_at: Math.floor(Date.now() / 1000),
});

const server = createServer((request, response) => {
  const answer = (status: number, body: unknown): void => {
    response.writeHead(status, { ...CORS, 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
  };

  if (request.method === 'OPTIONS') {
    response.writeHead(204, CORS);
    response.end();
    return;
  }

  const url = new URL(request.url ?? '/', instanceUrl());
  const { pathname } = url;

  if (pathname === REVOKED_PATH) {
    answer(200, { revoked });
    return;
  }

  if (pathname === '/oauth/revoke') {
    void bodyOf(request).then((form) => {
      const token = new URLSearchParams(form).get('token');

      if (token !== null) revoked.push(token);
      answer(200, {});
    });
    return;
  }

  // GitLab's own API reads either header, and Doorkeeper a bearer one alone.
  const bearer = request.headers.authorization?.replace(/^Bearer /, '');
  const presented = bearer ?? request.headers['private-token'];
  const held = tokenIn(typeof presented === 'string' ? presented : '');

  if (held === undefined) {
    answer(401, { message: '401 Unauthorized' });
    return;
  }

  if (pathname === '/oauth/token/info') {
    if (bearer === undefined) answer(401, { error: 'invalid_token' });
    else answer(200, tokenInfo(held));
    return;
  }

  if (bearer === undefined && pathname === '/api/v4/personal_access_tokens/self') {
    answer(200, { granular: false, expires_at: null });
    return;
  }

  if (pathname === '/api/v4/personal_access_tokens/self/associations') {
    answer(200, { groups: [], projects: [] });
    return;
  }

  if (pathname === '/api/v4/user') {
    answer(200, {
      id: held.account,
      username: held.username,
      name: 'A Signed In Viewer',
      avatar_url: null,
      web_url: `${instanceUrl()}/${held.username}`,
      created_at: '2020-01-01T00:00:00Z',
      bio: '',
    });
    return;
  }

  if (pathname !== GRAPHQL && !pathname.startsWith('/api/v4/')) {
    answer(404, { message: '404 Not Found' });
    return;
  }

  void gathered(request, url.href, pathname).then(({ status, body }) => answer(status, body));
});

server.listen(INSTANCE_PORT);
