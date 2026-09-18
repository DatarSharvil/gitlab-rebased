import { createServer, type IncomingMessage } from 'node:http';
import type { TokenAuth } from '~/cli/client';
import { ApiRequestError } from '~/cli/request_failure';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '~/cli/testing/gitlab_double';
import { CALIBRATED_WORLD } from '~/cli/testing/world';
import { AN_ACCOUNT, INSTANCE_PORT, instanceUrl, REVOKED_PATH } from './instance';

/**
 * An instance for the smoke run to be an account on. The service asks one who an authorisation
 * belongs to before it renders, and that request is the server's rather than the browser's — so it
 * reaches the network and nothing a spec can intercept. This is what it reaches.
 *
 * A separate origin, as a real one is, which puts the browser's half of the dance cross-origin. The
 * sign-in spec still stubs those endpoints; what it cannot stub is the preflight Chromium sends
 * before the one request there that needs one. Answering that is this server's other job.
 *
 * The third is the API a browser gather reads. Those requests a spec could intercept, and one that
 * did would prove a page filling from Playwright rather than from an instance — so they are
 * answered here, out of the same world the CLI's own suites are gathered from.
 */
const PORT = Number(process.env.PORT ?? INSTANCE_PORT);

/**
 * `max-age` because a gather is hundreds of requests to this origin, every one of which needs a
 * preflight for the header it carries: unanswered, Chromium asks again five seconds later.
 */
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, private-token',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-max-age': '600',
};

const GRAPHQL = '/api/graphql';

/**
 * The world the reference run is gathered from, and an OAuth token because that is what a browser
 * holds. The measured one rather than the landmarks: this is the only place a gather is watched
 * filling a page, and a world small enough to finish instantly fills it all at once.
 */
const world = gitlabDouble({ ...NOTHING_FOREIGN_IS_READABLE, oauthToken: true }, CALIBRATED_WORLD);

/** Every token handed back, so a spec can ask whether one reached here rather than only left. */
const revoked: string[] = [];

/** Whole, rather than on the request: a body the browser dropped halfway is not one this answered. */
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

/** The double refuses the way an instance does, so the refusal is answered the way one answers it. */
const refusal = (error: unknown): Answer => {
  if (!(error instanceof ApiRequestError)) return { status: 500, body: { message: String(error) } };

  // A GraphQL refusal is a 200 carrying errors, which is the shape the client reads them out of.
  const body = error.graphQLErrors.length > 0 ? { errors: error.graphQLErrors } : { message: error.message };

  return { status: error.status ?? 500, body };
};

/** The double answers off a world in memory and reads no signal, so this is one that never fires. */
const noDeadline = (): AbortSignal => new AbortController().signal;

/**
 * A real instance answers in tens of milliseconds and this one, on the same machine and out of a
 * map, in none — which finishes a run of hundreds of requests before a page can be watched filling.
 * Paced so a spec sees the phases a person does, and on the gather's routes alone, which is why no
 * other spec waits for it. The run then costs the pace rather than the machine, so what a case can
 * say about when a figure arrived relative to the end of the run holds on a slower one too.
 */
const PACE_MS = 20;

const gathered = async (request: IncomingMessage, url: string, pathname: string): Promise<Answer> => {
  // Which header the token arrived in, which is what Doorkeeper's own route turns on.
  const auth: TokenAuth = request.headers.authorization === undefined ? 'private-token' : 'bearer';

  await new Promise((paced) => setTimeout(paced, PACE_MS));
  try {
    if (pathname !== GRAPHQL) return { status: 200, body: await world.rest(url, noDeadline(), auth) };

    const asked = JSON.parse(await bodyOf(request));

    return { status: 200, body: { data: await world.gql(asked.query, asked.variables ?? {}, noDeadline()) } };
  } catch (error) {
    return refusal(error);
  }
};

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

  const url = new URL(request.url ?? '/', instanceUrl(PORT));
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

  // Either header, as GitLab's own API reads either: a browser gather holds a bearer token, and a
  // run on the server carries a personal access token the way the command line carries one.
  const presented = request.headers.authorization?.replace(/^Bearer /, '') ?? request.headers['private-token'];
  const held = AN_ACCOUNT.exec(typeof presented === 'string' ? presented : '');

  if (held === null) {
    answer(401, { message: '401 Unauthorized' });
    return;
  }

  if (pathname === '/api/v4/user') {
    answer(200, { id: Number(held[1]), username: held[2], name: 'A Signed In Viewer', avatar_url: null });
    return;
  }

  if (pathname !== GRAPHQL && !pathname.startsWith('/api/v4/') && pathname !== '/oauth/token/info') {
    answer(404, { message: '404 Not Found' });
    return;
  }

  void gathered(request, url.href, pathname).then(({ status, body }) => answer(status, body));
});

server.listen(PORT);
