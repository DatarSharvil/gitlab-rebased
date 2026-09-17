import { createServer } from 'node:http';
import { AN_ACCOUNT, INSTANCE_PORT, instanceUrl, REVOKED_PATH } from './instance';

/**
 * An instance for the smoke run to be an account on. The service asks one who an authorisation
 * belongs to before it renders, and that request is the server's rather than the browser's — so it
 * reaches the network and nothing a spec can intercept. This is what it reaches.
 *
 * A separate origin, as a real one is, which puts the browser's half of the dance cross-origin. The
 * sign-in spec still stubs those endpoints; what it cannot stub is the preflight Chromium sends
 * before the one request there that needs one. Answering that is this server's other job.
 */
const PORT = Number(process.env.PORT ?? INSTANCE_PORT);

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

/** Every token handed back, so a spec can ask whether one reached here rather than only left. */
const revoked: string[] = [];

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

  const { pathname } = new URL(request.url ?? '/', instanceUrl(PORT));

  if (pathname === REVOKED_PATH) {
    answer(200, { revoked });
    return;
  }

  if (pathname === '/oauth/revoke') {
    let form = '';

    request.on('data', (chunk) => {
      form += String(chunk);
    });
    // On the end of the body rather than on the request: what says the token arrived is that all of
    // it did, and a request the browser dropped halfway is the failure this answers about.
    request.on('end', () => {
      const token = new URLSearchParams(form).get('token');

      if (token !== null) revoked.push(token);
      answer(200, {});
    });
    return;
  }

  if (pathname !== '/api/v4/user') {
    answer(404, { message: '404 Not Found' });
    return;
  }

  const held = AN_ACCOUNT.exec(request.headers.authorization?.replace(/^Bearer /, '') ?? '');

  if (held === null) {
    answer(401, { message: '401 Unauthorized' });
    return;
  }

  answer(200, { id: Number(held[1]), username: held[2], name: 'A Signed In Viewer', avatar_url: null });
});

server.listen(PORT);
