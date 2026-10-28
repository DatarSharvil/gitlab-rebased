import { describe, expect, it } from 'vitest';
import { meters } from '../metrics/meters';
import { SESSION } from '../session/jar';
import { aStore } from '../testing/memoryStore';
import { scraped } from '../testing/scraped';
import { told } from './telling';

const NOW = Date.parse('2027-01-02T03:04:05.000Z');

const telling = async (body: unknown, signedIn = true) => {
  const sessions = aStore();
  const counted = meters();
  const reference = await sessions.open({ accessToken: 'a-token', expiresAt: NOW + 60_000 });
  const sent = JSON.stringify(body);
  const request = new Request('https://rebased.example.com/gathered', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'content-length': String(sent.length),
      ...(signedIn && { cookie: `${SESSION}=${reference}` }),
    },
    body: sent,
  });
  const { status } = await told(request, { sessions, now: NOW, meters: counted });

  return { status, read: (series: string) => scraped(counted, series) };
};

describe('a gather the browser tells the service of', () => {
  it('is counted as started, as gathered with how long it took, and as stopped with why', async () => {
    const started = await telling({ state: 'started' });
    const gathered = await telling({ state: 'gathered', seconds: 306 });
    const stopped = await telling({ state: 'stopped', reason: 'rate limit' });

    expect([started.status, gathered.status, stopped.status]).toEqual([204, 204, 204]);
    expect(await started.read('rebased_gathers_started_total{where="browser"}')).toBe(1);
    expect(await gathered.read('rebased_gathers_total{where="browser",outcome="gathered"}')).toBe(1);
    expect(await gathered.read('rebased_gather_duration_seconds_sum{where="browser"}')).toBe(306);
    expect(await stopped.read('rebased_gathers_total{where="browser",outcome="stopped",reason="rate limit"}')).toBe(1);
  });

  it.each([
    ['by nobody signed in', { state: 'started' }, false, 401],
    ['with a reason that is no class of one', { state: 'stopped', reason: 'GitLab answered 403 at /alice' }, true, 400],
  ])('is refused and counted nowhere, told %s', async (_case, body, signedIn, status) => {
    const { status: answered, read } = await telling(body, signedIn);

    expect(answered).toBe(status);
    expect(await read('rebased_gathers_started_total{where="browser"}')).toBe(0);
    expect(await read('rebased_gathers_total{where="browser",outcome="stopped",reason="other"}')).toBe(0);
  });
});
