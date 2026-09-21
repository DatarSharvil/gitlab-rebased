import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COOKIE_NAME, unlockedCookie } from './gating/gate';
import { onRequest } from './middleware';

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

const tokenFor = async (password: string): Promise<string> =>
  (await unlockedCookie(password, true)).slice(`${COOKIE_NAME}=`.length).split(';')[0];

describe('what the middleware does with a request', () => {
  afterEach(() => vi.unstubAllEnvs());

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
