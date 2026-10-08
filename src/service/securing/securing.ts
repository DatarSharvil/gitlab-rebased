import type { IncomingMessage, Server, ServerResponse } from 'node:http';

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000',
  'cross-origin-opener-policy': 'same-origin',
  // Node lets headers passed to `writeHead` win, so a page's own policy replaces this one.
  'content-security-policy': "frame-ancestors 'none'",
};

const NOT_MODIFIED = 304;

const stamp = (_request: IncomingMessage, response: ServerResponse): void => {
  const writeHead = response.writeHead.bind(response) as (...args: unknown[]) => ServerResponse;

  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value);
  // A browser replaces the headers it stored with a 304's, and so would drop the policy the page came with.
  response.writeHead = ((status: number, ...rest: unknown[]) => {
    if (status === NOT_MODIFIED) response.removeHeader('content-security-policy');
    return writeHead(status, ...rest);
  }) as ServerResponse['writeHead'];
};

export const securing = (server: Server): Server => server.prependListener('request', stamp);
