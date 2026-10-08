import { once } from 'node:events';
import { createServer, type RequestListener, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { securing } from './securing';

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000',
  'cross-origin-opener-policy': 'same-origin',
  'content-security-policy': "frame-ancestors 'none'",
};

const PAGE_POLICY = "default-src 'self'; frame-ancestors 'none'";

let serving: Server | undefined;

afterEach(() => {
  serving?.closeAllConnections();
  serving?.close();
  serving = undefined;
});

const answeredBy = async (listener: RequestListener): Promise<Response> => {
  serving = securing(createServer(listener));
  serving.listen(0, '127.0.0.1');
  await once(serving, 'listening');

  return fetch(`http://127.0.0.1:${(serving.address() as AddressInfo).port}/favicon.ico`);
};

const carried = (answer: Response) =>
  Object.fromEntries(Object.keys(SECURITY_HEADERS).map((name) => [name, answer.headers.get(name)]));

describe('what the server answers every request with', () => {
  it('carries the security headers on a file served as it is on disk, which no middleware sees', async () => {
    const answer = await answeredBy((_request, response) => {
      response.setHeader('content-type', 'image/x-icon');
      response.end('an icon');
    });

    expect(carried(answer)).toEqual(SECURITY_HEADERS);
    expect(answer.headers.get('content-type')).toBe('image/x-icon');
  });

  it('carries them on an answer written with headers of its own, as Astro writes one', async () => {
    const answer = await answeredBy((_request, response) => {
      response.writeHead(500, { 'cache-control': 'no-store' });
      response.end();
    });

    expect(answer.status).toBe(500);
    expect(carried(answer)).toEqual(SECURITY_HEADERS);
    expect(answer.headers.get('cache-control')).toBe('no-store');
  });

  it('keeps the policy a page was rendered with, and forbids framing where there is none', async () => {
    const page = await answeredBy((_request, response) => {
      response.writeHead(200, { 'content-security-policy': PAGE_POLICY });
      response.end('a page');
    });

    expect(page.headers.get('content-security-policy')).toBe(PAGE_POLICY);
  });

  it.each([
    ['written with headers of its own, as Astro writes one', (response: ServerResponse) => response.writeHead(304, { etag: 'W/"held"' }).end()], // biome-ignore format: one case a line
    ['written without, as a file is', (response: ServerResponse) => Object.assign(response, { statusCode: 304 }).end()],
  ])(
    'sends no policy with an answer that what the browser holds is unchanged, %s, which keeps its own',
    async (_case, answering) => {
      const unchanged = await answeredBy((_request, response) => answering(response));
      const { 'content-security-policy': _policy, ...theRest } = SECURITY_HEADERS;

      expect(unchanged.status).toBe(304);
      expect(carried(unchanged)).toEqual({ ...theRest, 'content-security-policy': null });
    },
  );
});
