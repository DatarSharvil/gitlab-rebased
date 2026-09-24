import { SpanKind, SpanStatusCode } from '@opentelemetry/api';
import type { ReadableSpan } from '@opentelemetry/sdk-trace';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COOKIE_NAME, unlockedCookie } from './gating/gate';
import { log } from './logging/serviceLog';
import { theMeters } from './metrics/meters';
import { onRequest } from './middleware';
import { LEGACY } from './session/jar';
import { readable, recordedSpans } from './testing/recordedSpans';
import { scraped } from './testing/scraped';
import { writtenLines } from './testing/stdout';

const PASSWORD = 'a-password-long-enough-to-be-a-gate';

const WENT_THROUGH = new Response('went through');

const asking = (path: string, method = 'GET', cookie?: string) => {
  const url = new URL(`https://rebased.example.com${path}`);
  const request = new Request(url, { method, headers: cookie === undefined ? {} : { cookie } });

  return { url, request };
};

const ran = async (path: string, method = 'GET', cookie?: string): Promise<Response> => {
  const { url, request } = asking(path, method, cookie);
  const answered = await onRequest({ request, url } as never, (() => WENT_THROUGH) as never);

  return answered as Response;
};

let written: Record<string, unknown>[] = [];

beforeEach(() => {
  written = writtenLines();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const tokenFor = async (password: string): Promise<string> =>
  (await unlockedCookie(password)).slice(`${COOKIE_NAME}=`.length).split(';')[0];

describe('what the middleware does with a request', () => {
  describe('where the deployment is gated', () => {
    beforeEach(() => vi.stubEnv('REBASED_GATE_PASSWORD', PASSWORD));

    it('sends a reader who has not unlocked to the page that unlocks it, and back after', async () => {
      const answered = await ran('/dmeister93/2025?a=1');

      expect(answered.status).toBe(303);
      expect(answered.headers.get('location')).toBe('/unlock?to=%2Fdmeister93%2F2025%3Fa%3D1');
      expect(answered.headers.get('cache-control')).toBe('no-store');
    });

    it('lets the unlock page itself through, or there would be no way in', async () => {
      expect(await ran('/unlock')).toBe(WENT_THROUGH);
    });

    it.each(['/up', '/live'])(
      'lets the probe at %s through, a probe having nobody to enter a password',
      async (path) => {
        expect(await ran(path)).toBe(WENT_THROUGH);
      },
    );

    it('lets a reader who has unlocked through', async () => {
      expect(await ran('/', 'GET', `${COOKIE_NAME}=${await tokenFor(PASSWORD)}`)).toBe(WENT_THROUGH);
    });

    it('refuses a cookie minted for another password', async () => {
      const answered = await ran('/', 'GET', `${COOKIE_NAME}=${await tokenFor('another-password')}`);

      expect(answered.status).toBe(303);
    });

    it.each(['POST', 'PUT', 'DELETE'])('answers %s with 401 rather than sending it to a form', async (method) => {
      const answered = await ran('/publish', method);

      expect(answered.status).toBe(401);
      expect(answered.headers.get('location')).toBeNull();
      expect(answered.headers.get('cache-control')).toBe('no-store');
    });
  });

  describe('where it is not', () => {
    it.each([
      ['nothing is set', undefined],
      ['it is set to nothing', ''],
      ['it is set to spaces', '   '],
    ])('lets everything through where %s', async (_case, password) => {
      vi.stubEnv('REBASED_GATE_PASSWORD', password);

      expect(await ran('/dmeister93/2025')).toBe(WENT_THROUGH);
      expect(await ran('/publish', 'POST')).toBe(WENT_THROUGH);
    });
  });

  it('takes the cookie a browser carried from before sessions off it, and sends it back where it was going', async () => {
    const answered = await ran('/dmeister93/2025', 'GET', `${LEGACY}=signed-in`);

    expect(answered.status).toBe(307);
    expect(answered.headers.get('location')).toBe('/dmeister93/2025');
    expect(answered.headers.getSetCookie()).toEqual([expect.stringMatching(new RegExp(`^${LEGACY}=;.*Max-Age=0`))]);
  });
});

describe('what the middleware writes down about a request', () => {
  const REQUEST_ID = '01JAZ7Q2X9KX3N8M4V5T6R7S8P';

  const answering = (
    path: string,
    answer: () => Response | Promise<Response>,
    { routePattern = '/[subject]/[...year]', method = 'GET' } = {},
  ) => {
    const url = new URL(`https://rebased.example.com${path}`);
    const request = new Request(url, { method, headers: { 'x-request-id': REQUEST_ID } });

    return onRequest({ request, url, routePattern } as never, answer as never) as Promise<Response>;
  };

  const BOOM = new Error('No store at localhost:5432');

  beforeEach(() => vi.stubEnv('DEV', false));

  it.each([
    ['a page it answered', '/dmeister93/2025', 200],
    ['a probe that passed', '/up', 200],
    ['a redirect', '/dmeister93', 302],
    ['a subject it holds nothing of', '/somebody-else/2025', 404],
  ])('writes nothing for %s, which is the request going as designed', async (_case, path, status) => {
    await answering(path, () => new Response(null, { status }));

    expect(written).toEqual([]);
  });

  it.each([
    ['sends to the unlock page', 'GET', 303],
    ['refuses', 'POST', 401],
  ])('writes nothing for a request the gate %s, which is the gate doing its job', async (_case, method, status) => {
    vi.stubEnv('REBASED_GATE_PASSWORD', PASSWORD);

    expect((await answering('/publish', () => WENT_THROUGH, { method })).status).toBe(status);
    expect(written).toEqual([]);
  });

  it('writes what a route writes while answering under the id the request arrived with', async () => {
    await answering('/publish', () => {
      log.write('Report refused', { reason: 'unreadable' });
      return new Response(null, { status: 400 });
    });

    expect(written).toEqual([expect.objectContaining({ message: 'Report refused', correlation_id: REQUEST_ID })]);
  });

  it('answers a route that threw with a 500, and writes it once, with its stack, under its own id', async () => {
    const answered = await answering('/dmeister93/2025?to=%2Fsomebody-else', () => Promise.reject(BOOM));

    expect(answered.status).toBe(500);
    expect(written).toEqual([
      {
        time: expect.any(String),
        severity: 'ERROR',
        message: 'Request failed',
        correlation_id: REQUEST_ID,
        route: '/[subject]/[...year]',
        method: 'GET',
        status: 500,
        error_type: 'Error',
        error_message: 'No store at localhost:5432',
        stack: expect.stringContaining('middleware.test.ts'),
      },
    ]);
    expect(JSON.stringify(written)).not.toMatch(/dmeister93|somebody-else|\?/);
  });

  it('hands a route that threw back to Astro in development, whose overlay shows it, and still writes it once', async () => {
    vi.stubEnv('DEV', true);

    await expect(answering('/dmeister93/2025', () => Promise.reject(BOOM))).rejects.toThrow(BOOM);
    expect(written).toEqual([expect.objectContaining({ message: 'Request failed', correlation_id: REQUEST_ID })]);
  });

  it('keeps the id of a request whose error page Astro renders through the middleware again', async () => {
    vi.stubEnv('DEV', true);
    const url = new URL('https://rebased.example.com/dmeister93/2025');
    const request = new Request(url);
    const context = { request, url, routePattern: '/[subject]/[...year]' } as never;

    await expect(onRequest(context, (() => Promise.reject(BOOM)) as never)).rejects.toThrow();
    await onRequest(context, (() => {
      log.write('Report refused', { reason: 'unreadable' });
      return new Response(null, { status: 500 });
    }) as never);

    expect(written.map(({ message }) => message)).toEqual(['Request failed', 'Report refused']);
    expect(new Set(written.map(({ correlation_id }) => correlation_id)).size).toBe(1);
  });
});

describe('what the middleware counts about a request', () => {
  const ROUTE = '/[subject]/[...year]';

  const counted = (status: string, route = ROUTE, method = 'GET') =>
    scraped(theMeters, `rebased_http_requests_total{route="${route}",method="${method}",status="${status}"}`);

  const timed = (route = ROUTE) =>
    scraped(theMeters, `rebased_http_request_duration_seconds_count{route="${route}",method="GET"}`);

  const answering = (path: string, answer: () => Response | Promise<Response>, routePattern = ROUTE) => {
    const url = new URL(`https://rebased.example.com${path}`);

    return onRequest({ request: new Request(url), url, routePattern } as never, answer as never) as Promise<Response>;
  };

  beforeEach(() => vi.stubEnv('DEV', false));

  it('counts a request under the template of the route that answered it and its status class', async () => {
    const [before, timedBefore] = [await counted('4xx'), await timed()];

    await answering('/somebody-else/2025', () => new Response(null, { status: 404 }));

    expect(await counted('4xx')).toBe(before + 1);
    expect(await timed()).toBe(timedBefore + 1);
    expect(await theMeters.exposition()).not.toContain('somebody-else');
  });

  it('counts a route that threw as the 500 it was answered with', async () => {
    const before = await counted('5xx');

    await answering('/dmeister93/2025', () => Promise.reject(new Error('No store')));

    expect(await counted('5xx')).toBe(before + 1);
  });

  it('counts a request the gate refused, under the route it was refused at', async () => {
    vi.stubEnv('REBASED_GATE_PASSWORD', PASSWORD);
    const before = await counted('3xx');

    await answering('/dmeister93/2025', () => WENT_THROUGH);

    expect(await counted('3xx')).toBe(before + 1);
  });

  it('counts once a request whose error page Astro renders through the middleware again', async () => {
    const url = new URL('https://rebased.example.com/nowhere');
    const context = { request: new Request(url), url, routePattern: '/404' } as never;
    const before = await counted('4xx', '/404');

    await onRequest(context, (() => new Response(null, { status: 404 })) as never);
    await onRequest(context, (() => new Response(null, { status: 404 })) as never);

    expect(await counted('4xx', '/404')).toBe(before + 1);
  });
});

describe('what the middleware traces about a request', () => {
  const ROUTE = '/[subject]/[...year]';

  let spans: () => ReadableSpan[] = () => [];

  const answering = (
    path: string,
    answer: () => Response | Promise<Response>,
    method = 'GET',
    routePattern = ROUTE,
  ) => {
    const url = new URL(`https://rebased.example.com${path}`);
    const request = new Request(url, { method, headers: { 'x-request-id': 'a-request' } });

    return onRequest({ request, url, routePattern } as never, answer as never) as Promise<Response>;
  };

  beforeEach(() => {
    vi.stubEnv('DEV', false);
    spans = recordedSpans();
  });

  it('is one span, named by the route template and method, with the status it was answered with', async () => {
    await answering('/somebody-else/2025?to=%2Felsewhere', () => new Response(null, { status: 404 }));

    expect(spans().map(readable)).toEqual([
      {
        name: `GET ${ROUTE}`,
        attributes: { 'http.route': ROUTE, 'http.request.method': 'GET', 'http.response.status_code': 404 },
        status: { code: SpanStatusCode.UNSET },
        events: [],
        links: [],
      },
    ]);
    expect(spans()[0].kind).toBe(SpanKind.SERVER);
  });

  it('marks a route that threw as failed, and carries neither its message nor the address', async () => {
    await answering('/dmeister93/2025?q=secret', () => Promise.reject(new Error('No store for dmeister93')));

    expect(spans().map(readable)).toEqual([
      expect.objectContaining({
        attributes: expect.objectContaining({ 'http.response.status_code': 500 }),
        status: { code: SpanStatusCode.ERROR },
        events: [],
      }),
    ]);
    expect(JSON.stringify(spans().map(readable))).not.toMatch(/dmeister93|secret|\?/);
  });

  it('names a method no route answers as other, a client choosing it', async () => {
    await answering('/nowhere', () => new Response(null, { status: 404 }), 'BREW', '/404');

    expect(spans().map(({ name, attributes }) => [name, attributes['http.request.method']])).toEqual([
      ['HTTP /404', '_OTHER'],
    ]);
  });

  it('is one span for a request whose error page Astro renders through the middleware again', async () => {
    const url = new URL('https://rebased.example.com/nowhere');
    const context = { request: new Request(url), url, routePattern: '/404' } as never;

    await onRequest(context, (() => new Response(null, { status: 404 })) as never);
    await onRequest(context, (() => new Response(null, { status: 404 })) as never);

    expect(spans()).toHaveLength(1);
  });
});
