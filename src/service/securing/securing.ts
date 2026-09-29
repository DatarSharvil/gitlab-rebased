import type { IncomingMessage, Server, ServerResponse } from 'node:http';

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000',
  'cross-origin-opener-policy': 'same-origin',
  // Node lets headers passed to `writeHead` win, so a page's own policy replaces this one.
  'content-security-policy': "frame-ancestors 'none'",
};

const stamp = (_request: IncomingMessage, response: ServerResponse): void => {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value);
};

export const securing = (server: Server): Server => server.prependListener('request', stamp);
