import { type Application, type Credential, type Viewer, type Vouched, whoHolds } from '../authorising/authorisation';
import type { Health, InstanceFailure } from '../logging/health';
import { type Asked, clientIn, type Rationed, type Rationing } from './rationing';

/** A GitLab account number is an instance's own: user 42 on one is nobody in particular on another. */
export interface Viewing {
  readonly instanceUrl: string;
  readonly viewer: Viewer;
}

const A_SUBJECT_ID = /^gid:\/\/gitlab\/User\/([1-9]\d*)$/;

/** An instance can accept a connection and then say nothing, for as long as it cares to. */
export const ANSWER_WITHIN_MS = 3_000;

export const accountIn = (subjectId: string): number | undefined => {
  const named = A_SUBJECT_ID.exec(subjectId)?.[1];
  const account = Number(named);

  return Number.isSafeInteger(account) ? account : undefined;
};

export const subjectIdOf = (account: number): string => `gid://gitlab/User/${account}`;

export const anAddress = (instanceUrl: string): string | undefined => {
  try {
    const { origin, pathname } = new URL(instanceUrl);

    return `${origin}${pathname}`.replace(/\/+$/, '');
  } catch {
    return undefined;
  }
};

export const sameInstance = (one: string, other: string): boolean => {
  const named = anAddress(one);

  return named !== undefined && named === anAddress(other);
};

const SERVER_ERROR = 500;

type Vouching = Viewing & Pick<Vouched, 'secondsLeft'>;

const asking = async (
  application: Application,
  credential: Credential,
  send: typeof fetch,
  health: Health<InstanceFailure>,
): Promise<Asked<Vouching>> => {
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), ANSWER_WITHIN_MS);
  let unreached = false;
  let failing = false;

  try {
    const { viewer, secondsLeft } = await whoHolds(application, credential, async (input, init) => {
      const response = await send(input, { ...init, signal: deadline.signal }).catch((cause: unknown) => {
        unreached = true;
        throw cause;
      });

      failing ||= response.status >= SERVER_ERROR;
      return response;
    });

    health.answered();
    return { answer: { instanceUrl: application.instanceUrl, viewer, secondsLeft } };
  } catch {
    if (deadline.signal.aborted) health.failed('timeout');
    else if (unreached) health.failed('network');
    else if (failing) health.failed('status');
    else {
      health.answered();
      return 'refused';
    }
    return 'unanswered';
  } finally {
    clearTimeout(timer);
  }
};

export const whoseSessionItIs = (
  application: Application,
  held: Credential,
  send: typeof fetch,
  health: Health<InstanceFailure>,
  rationing: Rationing,
  afresh?: boolean,
): Promise<Vouching | undefined> =>
  rationing.held(held.accessToken, () => asking(application, held, send, health), afresh);

export const whoPresentsIt = (
  application: Application,
  credential: Credential,
  headers: Headers,
  send: typeof fetch,
  health: Health<InstanceFailure>,
  rationing: Rationing,
): Promise<Vouching | undefined | Rationed> =>
  rationing.presented(credential.accessToken, clientIn(headers), () => asking(application, credential, send, health));
