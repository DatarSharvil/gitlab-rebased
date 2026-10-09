import { GitLabApiClient, type GitLabTransport } from './client';
import type { Logger } from './run/logger';
import { ApiRequestError, LimitTooLong } from './run/request_failure';

const WAITS_AT_MOST_MS = 3_600_000;

const A_MINUTE_MS = 60_000;

const isALimit = (cause: unknown): cause is ApiRequestError => cause instanceof ApiRequestError && cause.status === 429;

/** GitLab.com's limits run by the minute, and its Projects, Groups and Users APIs answer a 429 with no header. */
const resumesAt = ({ retryAfterMs, resetsAt }: ApiRequestError, now: number): number => {
  if (retryAfterMs !== undefined) return now + retryAfterMs;
  if (resetsAt !== undefined && resetsAt > now) return resetsAt;
  return (Math.floor(now / A_MINUTE_MS) + 1) * A_MINUTE_MS;
};

export interface Pausing {
  readonly limited?: () => void;
  readonly waiting?: (until: number) => void;
}

export interface Pause {
  through(transport: GitLabTransport, abandoned?: AbortSignal): GitLabTransport;
  until(): number | undefined;
}

export const aPause = ({ limited = () => undefined, waiting = () => undefined }: Pausing = {}): Pause => {
  let until = 0;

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
    abandoned?: AbortSignal,
  ): Promise<T> => {
    for (;;) {
      let waited = false;

      for (let left = until - Date.now(); left > 0 && !abandoned?.aborted; left = until - Date.now()) {
        if (left > WAITS_AT_MOST_MS) throw new LimitTooLong(left, WAITS_AT_MOST_MS);
        waited = true;
        await waitOut(left, abandoned);
      }
      try {
        return await send(waited ? AbortSignal.timeout(GitLabApiClient.REQUEST_TIMEOUT_MS) : signal);
      } catch (cause) {
        if (!isALimit(cause)) throw cause;
        limited();
        if (abandoned?.aborted) throw cause;
        const asked = resumesAt(cause, Date.now());

        if (asked > until) {
          until = asked;
          if (asked - Date.now() <= WAITS_AT_MOST_MS) waiting(asked);
        }
      }
    }
  };

  return {
    through: (transport, abandoned) => ({
      gql: (query, variables, signal) => sending(signal, (sent) => transport.gql(query, variables, sent), abandoned),
      rest: (url, signal, auth) => sending(signal, (sent) => transport.rest(url, sent, auth), abandoned),
    }),
    until: () => (until > Date.now() ? until : undefined),
  };
};

const MS = 1000;

export const aPauseSaying = (logger: Logger): Pause =>
  aPause({
    waiting: (until) =>
      logger.warning(
        `Waiting ${Math.round((until - Date.now()) / MS)}s for GitLab's rate limit, until ${new Date(until).toISOString().slice(11, 19)} UTC`,
      ),
  });
