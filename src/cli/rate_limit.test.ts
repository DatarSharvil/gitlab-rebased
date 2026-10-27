import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GitLabApiClient } from './client';
import { aPause, type Pause } from './rate_limit';
import { mostInAMinute } from './testing/most_in_a_minute';

const A_MINUTE_MS = 60_000;

const CEILING = 10;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: Date.parse('2027-01-02T03:04:05.000Z') });
});

afterEach(() => {
  vi.useRealTimers();
});

const ran = async (pause: Pause, requests: number, sent: number[]): Promise<void> => {
  const answer = async <T>(): Promise<T> => {
    sent.push(Date.now());
    return {} as T;
  };
  const transport = pause.through({ gql: answer, envelope: answer, rest: answer });
  let left = requests;
  const asking = async (): Promise<void> => {
    while (left-- > 0) await transport.rest('/user', AbortSignal.timeout(A_MINUTE_MS), 'private-token');
  };

  await Promise.all(Array.from({ length: GitLabApiClient.CONCURRENCY }, asking));
};

it('gives the window to the run that spent the least, so a light run starting later is paced as if alone', async () => {
  const pause = aPause({ perMinute: CEILING });
  const sent: number[] = [];
  let lightEnded = false;

  void ran(pause, 2_000, sent);
  await vi.advanceTimersByTimeAsync(10 * A_MINUTE_MS);
  void ran(pause, 100, sent).then(() => {
    lightEnded = true;
  });
  await vi.advanceTimersByTimeAsync((100 / CEILING) * A_MINUTE_MS);

  expect(lightEnded).toBe(true);
  expect(mostInAMinute(sent)).toBe(CEILING);
});
