import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GitLabApiClient, type GitLabTransport } from './client';
import { aPause, aPauseSaying, type Pause } from './rate_limit';
import { LimitTooLong, requestFailure } from './run/request_failure';
import { mostInAMinute } from './testing/most_in_a_minute';
import { silentLogger } from './testing/silent_logger';

const FROM = Date.parse('2027-01-02T03:04:05.000Z');

const AN_HOUR_MS = 3_600_000;

interface Answer {
  readonly headers?: Record<string, string>;
  readonly limited?: true;
}

const anInstance = (answering: (asked: number) => Answer = () => ({})) => {
  const sent: number[] = [];
  const unasked = () => Promise.reject(new Error('Only REST is asked here'));
  const transport: GitLabTransport = {
    gql: unasked,
    envelope: unasked,
    rest: async (_url, _signal, heard) => {
      const { headers = {}, limited } = answering(sent.push(Date.now()));

      if (limited) throw await requestFailure({ rest: new Response(null, { status: 429, headers }) });
      heard?.(new Headers(headers));
      return undefined as never;
    },
  };

  return { sent, transport };
};

const settled = async <T>(running: Promise<T>): Promise<T> => {
  let done = false;
  const watched = running.finally(() => {
    done = true;
  });

  while (!done) await vi.advanceTimersToNextTimerAsync();
  return watched;
};

const asked = (pause: Pause, transport: GitLabTransport): Promise<unknown> =>
  pause.through(transport).rest('/user', new AbortController().signal);

const sentInTurn = async (pause: Pause, answering: (asked: number) => Answer, times: number): Promise<number[]> => {
  const { sent, transport } = anInstance(answering);

  await settled(
    (async () => {
      for (let each = 0; each < times; each++) await asked(pause, transport);
    })(),
  );
  return sent;
};

const limitedFirst =
  (headers: Record<string, string>, times = 1) =>
  (asked: number): Answer =>
    asked <= times ? { headers, limited: true } : {};

describe('a pause', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: FROM });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends no more than its ceiling in any minute', async () => {
    const sent = await sentInTurn(aPause({ perMinute: 10 }), () => ({}), 25);

    expect(sent).toHaveLength(25);
    expect(mostInAMinute(sent)).toBe(10);
  });

  it.each([
    ['lowers it to nine tenths of a lower RateLimit-Limit', 90, '20', 18],
    ['never raises it for a higher one', 10, '2000', 10],
  ])('%s', async (_case, perMinute, limit, most) => {
    const sent = await sentInTurn(aPause({ perMinute }), () => ({ headers: { 'ratelimit-limit': limit } }), 40);

    expect(mostInAMinute(sent)).toBe(most);
  });

  it('sends nothing more until GitLab’s limit resets once it says fewer are left than could be in flight', async () => {
    const resets = FROM + 90_000;
    const headers = {
      'ratelimit-remaining': String(GitLabApiClient.CONCURRENCY - 1),
      'ratelimit-resettime': new Date(resets).toUTCString(),
    };

    expect(await sentInTurn(aPause(), () => ({ headers }), 2)).toEqual([FROM, resets]);
  });

  it.each([
    ['the hour a Retry-After asks', { 'retry-after': '3600' }, FROM + AN_HOUR_MS],
    ['RateLimit-ResetTime, where it carries that', { 'ratelimit-resettime': 'Sat, 02 Jan 2027 03:06:30 GMT' }, Date.parse('2027-01-02T03:06:30Z')], // biome-ignore format: one case a line
    ['the next minute, where it carries no header', {}, Date.parse('2027-01-02T03:05:00Z')],
  ])('holds every request it is sent through after a 429, until %s, saying so', async (_case, headers, until) => {
    const pause = aPause();
    const { sent, transport } = anInstance(limitedFirst(headers));
    const limited = asked(pause, transport);

    await vi.advanceTimersByTimeAsync(0);
    expect(pause.until()).toBe(until);
    await settled(Promise.all([limited, asked(pause, transport)]));

    expect(sent).toEqual([FROM, until, until]);
    expect(pause.until()).toBeUndefined();
  });

  it('waits out a 429 however often GitLab answers one', async () => {
    expect(await sentInTurn(aPause(), limitedFirst({ 'retry-after': '1' }, 25), 1)).toHaveLength(26);
  });

  it('refuses a wait longer than an hour, waiting none of it', async () => {
    const waiting = vi.fn();
    const { transport } = anInstance(limitedFirst({ 'retry-after': '3601' }));

    await expect(asked(aPause({ waiting }), transport)).rejects.toThrow(LimitTooLong);
    expect(waiting).not.toHaveBeenCalled();
  });

  it('says once until when it waits, however many requests it holds', async () => {
    const logger = silentLogger();
    const pause = aPauseSaying(logger);
    const { transport } = anInstance(limitedFirst({ 'retry-after': '3600' }, 2));

    await settled(Promise.all([asked(pause, transport), asked(pause, transport)]));

    expect(logger.warnings).toEqual(["Waiting 3600s for GitLab's rate limit, until 04:04:05 UTC"]);
  });
});
