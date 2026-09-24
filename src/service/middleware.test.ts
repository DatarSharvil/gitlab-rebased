import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SitePath } from '~/web/components/sitePages';
import { COOKIE_NAME, unlockedCookie } from './gating/gate';
import { log } from './logging/serviceLog';
import { theMeters } from './metrics/meters';
import { onRequest } from './middleware';
import { LEGACY } from './session/jar';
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
  const answered = await onRequest({ request, url, locals: {} } as never, (() => WENT_THROUGH) as never);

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

    return onRequest({ request, url, routePattern, locals: {} } as never, answer as never) as Promise<Response>;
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
    const context = { request, url, routePattern: '/[subject]/[...year]', locals: {} } as never;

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

  const counted = (status: string, route = ROUTE, page = '') =>
    scraped(theMeters, `rebased_http_requests_total{route="${route}",method="GET",status="${status}",page="${page}"}`);

  const timed = (route = ROUTE, page = '') =>
    scraped(theMeters, `rebased_http_request_duration_seconds_count{route="${route}",method="GET",page="${page}"}`);

  const answering = (
    path: string,
    answer: (locals: App.Locals) => Response | Promise<Response>,
    routePattern = ROUTE,
  ) => {
    const url = new URL(`https://rebased.example.com${path}`);
    const locals: App.Locals = {};

    return onRequest(
      { request: new Request(url), url, routePattern, locals } as never,
      (() => answer(locals)) as never,
    ) as Promise<Response>;
  };

  beforeEach(() => vi.stubEnv('DEV', false));

  it.each<[string, SitePath]>([
    ['story', ''],
    ['stats', 'stats'],
  ])('counts a report page the route rendered under page="%s"', async (label, page) => {
    const [before, timedBefore] = [await counted('2xx', ROUTE, label), await timed(ROUTE, label)];

    await answering(`/dmeister93/2025/${page}`, (locals) => {
      locals.page = page;
      return new Response(null, { status: 200 });
    });

    expect(await counted('2xx', ROUTE, label)).toBe(before + 1);
    expect(await timed(ROUTE, label)).toBe(timedBefore + 1);
  });

  it.each([
    ['a redirect', '/dmeister93', ROUTE, 302, '3xx'],
    ['a subject it holds nothing of', '/somebody-else/2025/anything', ROUTE, 404, '4xx'],
    ['another route', '/publish', '/publish', 200, '2xx'],
  ])('counts %s, which rendered no report page, under an empty page', async (_case, path, route, status, kind) => {
    const before = await counted(kind, route);

    await answering(path, () => new Response(null, { status }), route);

    expect(await counted(kind, route)).toBe(before + 1);
  });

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
    const context = { request: new Request(url), url, routePattern: '/404', locals: {} } as never;
    const before = await counted('4xx', '/404');

    await onRequest(context, (() => new Response(null, { status: 404 })) as never);
    await onRequest(context, (() => new Response(null, { status: 404 })) as never);

    expect(await counted('4xx', '/404')).toBe(before + 1);
  });
});
