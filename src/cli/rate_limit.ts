import { GitLabApiClient, type GitLabTransport, type Heard } from './client';
import type { Logger } from './run/logger';
import { ApiRequestError, LimitTooLong, resetsAt } from './run/request_failure';

export const WAITS_AT_MOST_MS = 3_600_000;

const A_MINUTE_MS = 60_000;

const HEADROOM = 0.9;

/** GitLab.com's limit for a Free user, 100 a minute since 2026-10-19, with the same headroom. */
export const REQUESTS_PER_MINUTE = 90;

export const requestsPerMinute = (set: string | undefined): number => {
  const asked = Number(set);

  return Number.isInteger(asked) && asked > 0 ? asked : REQUESTS_PER_MINUTE;
};

const isALimit = (cause: unknown): cause is ApiRequestError => cause instanceof ApiRequestError && cause.status === 429;

/** GitLab.com's limits run by the minute, and its Projects, Groups and Users APIs answer a 429 with no header. */
const resumesAt = (
  { retryAfterMs, resetsAt }: Partial<Pick<ApiRequestError, 'retryAfterMs' | 'resetsAt'>>,
  now: number,
): number => {
  if (retryAfterMs !== undefined) return now + retryAfterMs;
  if (resetsAt !== undefined && resetsAt > now) return resetsAt;
  return (Math.floor(now / A_MINUTE_MS) + 1) * A_MINUTE_MS;
};

export interface Pausing {
  readonly waiting?: (until: number) => void;
  readonly perMinute?: number;
}

interface Observing {
  readonly abandoned?: AbortSignal;
  readonly limited?: () => void;
  readonly paced?: (ms: number) => void;
}

export interface Pause {
  through(transport: GitLabTransport, observing?: Observing): GitLabTransport;
  until(): number | undefined;
}

export const aPause = ({ waiting = () => undefined, perMinute = Number.POSITIVE_INFINITY }: Pausing = {}): Pause => {
  let until = 0;
  let ceiling = perMinute;
  let pacedUntil = 0;
  const sent: number[] = [];

  const pacedTo = (from: number, opens: number): number => {
    const added = Math.max(0, opens - Math.max(from, pacedUntil));

    pacedUntil = Math.max(pacedUntil, opens);
    return added;
  };

  const opensAt = (now: number): number => {
    while (sent.length > 0 && sent[0] <= now - A_MINUTE_MS) sent.shift();
    return sent.length < ceiling ? 0 : sent[sent.length - ceiling] + A_MINUTE_MS;
  };

  const hold = (asked: number): void => {
    if (asked <= until) return;
    until = asked;
    if (asked - Date.now() <= WAITS_AT_MOST_MS) waiting(asked);
  };

  const heard: Heard = (headers) => {
    const limit = Number(headers.get('ratelimit-limit'));
    const remaining = headers.get('ratelimit-remaining');

    if (limit > 0) ceiling = Math.min(ceiling, Math.max(1, Math.floor(limit * HEADROOM)));
    if (remaining !== null && Number(remaining) < GitLabApiClient.CONCURRENCY) {
      hold(resumesAt({ resetsAt: resetsAt(headers) }, Date.now()));
    }
  };

  const waitOut = (left: number, abandoned?: AbortSignal): Promise<void> =>
    new Promise((resume) => {
      const resumed = (): void => {
        clearTimeout(resuming);
        abandoned?.removeEventListener('abort', resumed);
        resume();
      };
      const resuming = setTimeout(resumed, left);

      abandoned?.addEventListener('abort', resumed, { once: true });
    });

  const sending = async <T>(
    signal: AbortSignal,
    send: (signal: AbortSignal) => Promise<T>,
    { abandoned, limited, paced }: Observing,
  ): Promise<T> => {
    for (;;) {
      let waited = false;

      for (let now = Date.now(); !abandoned?.aborted; now = Date.now()) {
        const opens = opensAt(now);
        const wait = Math.max(until, opens) - now;

        if (wait <= 0) break;
        if (wait > WAITS_AT_MOST_MS) throw new LimitTooLong(wait, WAITS_AT_MOST_MS);
        paced?.(pacedTo(Math.max(now, until), opens));
        waited = true;
        await waitOut(wait, abandoned);
      }
      if (!abandoned?.aborted) sent.push(Date.now());
      try {
        return await send(waited ? AbortSignal.timeout(GitLabApiClient.REQUEST_TIMEOUT_MS) : signal);
      } catch (cause) {
        if (!isALimit(cause)) throw cause;
        limited?.();
        if (abandoned?.aborted) throw cause;
        hold(resumesAt(cause, Date.now()));
      }
    }
  };

  const alsoHeard =
    (also?: Heard): Heard =>
    (headers) => {
      heard(headers);
      also?.(headers);
    };

  return {
    through: (transport, observing = {}) => ({
      gql: (query, variables, signal, also) =>
        sending(signal, (sent) => transport.gql(query, variables, sent, alsoHeard(also)), observing),
      envelope: (operations, signal, also) =>
        sending(signal, (sent) => transport.envelope(operations, sent, alsoHeard(also)), observing),
      rest: (url, signal, auth, also) =>
        sending(signal, (sent) => transport.rest(url, sent, auth, alsoHeard(also)), observing),
    }),
    until: () => (until > Date.now() ? until : undefined),
  };
};

const MS = 1000;

export const aPauseSaying = (logger: Logger, perMinute?: number): Pause =>
  aPause({
    perMinute,
    waiting: (until) =>
      logger.warning(
        `Waiting ${Math.round((until - Date.now()) / MS)}s for GitLab's rate limit, until ${new Date(until).toISOString().slice(11, 19)} UTC`,
      ),
  });
