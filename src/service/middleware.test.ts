import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COOKIE_NAME, unlockedCookie } from './gating/gate';
import { log } from './logging/serviceLog';
import { onRequest } from './middleware';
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

    it('lets the health check through, a probe having nobody to enter a password', async () => {
      expect(await ran('/up')).toBe(WENT_THROUGH);
    });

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
});

describe('what the middleware writes down about a request', () => {
  const REQUEST_ID = '01JAZ7Q2X9KX3N8M4V5T6R7S8P';

  const answering = (
    path: string,
    answer: () => Response | Promise<Response>,
    routePattern = '/[subject]/[...year]',
  ) => {
    const url = new URL(`https://rebased.example.com${path}`);
    const request = new Request(url, { headers: { 'x-request-id': REQUEST_ID } });

    return onRequest({ request, url, routePattern } as never, answer as never) as Promise<Response>;
  };

  it('says what was asked, of which route, and how it was answered, under the id it arrived with', async () => {
    await answering('/dmeister93/2025?utm_source=a-newsletter#impact', () => new Response(null, { status: 200 }));

    expect(written).toEqual([
      expect.objectContaining({
        severity: 'INFO',
        correlation_id: REQUEST_ID,
        method: 'GET',
        url: 'https://rebased.example.com/[subject]/[...year]',
        status: 200,
        duration_s: expect.any(Number),
      }),
    ]);
  });

  it('names neither the subject nor a query string anywhere in the line', async () => {
    await answering('/dmeister93/2025?to=%2Fsomebody-else', () => new Response(null, { status: 404 }));

    expect(JSON.stringify(written)).not.toMatch(/dmeister93|somebody-else|\?/);
  });

  it('writes what a route says while answering under the same id as the answer', async () => {
    await answering(
      '/up',
      () => {
        log.info('Answering');
        return new Response(null, { status: 200 });
      },
      '/up',
    );

    expect(written.map(({ correlation_id }) => correlation_id)).toEqual([REQUEST_ID, REQUEST_ID]);
  });

  it('writes a gated request down as the redirect it was answered with', async () => {
    vi.stubEnv('REBASED_GATE_PASSWORD', PASSWORD);

    await answering('/dmeister93/2025', () => WENT_THROUGH);

    expect(written).toEqual([expect.objectContaining({ status: 303 })]);
  });

  it('writes a route that threw down as the 500 it becomes, with why, under its own id', async () => {
    const failing = answering('/dmeister93/2025', () => Promise.reject(new Error('No store at localhost:5432')));

    await expect(failing).rejects.toThrow('No store at localhost:5432');
    expect(written).toEqual([
      expect.objectContaining({
        severity: 'ERROR',
        status: 500,
        error_type: 'Error',
        error_message: 'No store at localhost:5432',
      }),
    ]);
  });

  it('writes one line for a request whose error page Astro renders through the middleware again', async () => {
    const url = new URL('https://rebased.example.com/dmeister93/2025');
    const request = new Request(url);
    const context = { request, url, routePattern: '/[subject]/[...year]' } as never;

    await expect(onRequest(context, (() => Promise.reject(new Error('boom'))) as never)).rejects.toThrow();
    await onRequest(context, (() => {
      log.error('Rendering the error page');
      return new Response(null, { status: 500 });
    }) as never);

    expect(written.map(({ message }) => message)).toEqual(['GET /[subject]/[...year] 500', 'Rendering the error page']);
    expect(new Set(written.map(({ correlation_id }) => correlation_id)).size).toBe(1);
  });
});
