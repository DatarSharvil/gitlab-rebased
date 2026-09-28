import {
  type Application,
  type Credential,
  credentialPresented,
  ISSUED_HERE,
  rememberedBy,
  type Taking,
  type Viewer,
  type Vouched,
  whoHolds,
} from '../authorising/authorisation';
import { type Health, type InstanceFailure, theInstanceHealth } from '../logging/health';
import { referenceSent } from '../session/jar';
import { type Asked, clientIn, type Rationed, type Rationing, theRationing } from './rationing';
import { type Provenance, type Sessions, theStore } from './store';

/** A GitLab account number is an instance's own: user 42 on one is nobody in particular on another. */
export interface Viewing {
  readonly instanceUrl: string;
  readonly viewer: Viewer;
}

/** One person's global id and nothing else — not a group's, and not a username. */
const A_SUBJECT_ID = /^gid:\/\/gitlab\/User\/([1-9]\d*)$/;

/** An instance can accept a connection and then say nothing, for as long as it cares to. */
export const ANSWER_WITHIN_MS = 3_000;

/** The account a report's subject is, as the instance it was gathered from numbers accounts. */
export const accountIn = (subjectId: string): number | undefined => {
  const named = A_SUBJECT_ID.exec(subjectId)?.[1];
  const account = Number(named);

  return Number.isSafeInteger(account) ? account : undefined;
};

export const subjectIdOf = (account: number): string => `gid://gitlab/User/${account}`;

/** Two spellings of one instance. A run records the address it was given, a deployment the same. */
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

const PUBLISHING: Taking = { personalAccessTokens: true };

type Vouching = Viewing & Pick<Vouched, 'secondsLeft'>;

const asking = async (
  application: Application,
  credential: Credential,
  send: typeof fetch,
  health: Health<InstanceFailure>,
  taking: Taking,
): Promise<Asked<Vouching>> => {
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), ANSWER_WITHIN_MS);
  let unreached = false;
  let failing = false;

  try {
    const { viewer, secondsLeft } = await whoHolds(
      application,
      credential,
      async (input, init) => {
        const response = await send(input, { ...init, signal: deadline.signal }).catch((cause: unknown) => {
          unreached = true;
          throw cause;
        });

        failing ||= response.status >= SERVER_ERROR;
        return response;
      },
      taking,
    );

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
): Promise<Vouching | undefined> =>
  rationing.held(rememberedBy(held, ISSUED_HERE), () => asking(application, held, send, health, ISSUED_HERE));

export const whoPresentsIt = (
  application: Application,
  credential: Credential,
  headers: Headers,
  send: typeof fetch,
  health: Health<InstanceFailure>,
  taking: Taking,
  rationing: Rationing,
): Promise<Vouching | undefined | Rationed> =>
  rationing.presented(rememberedBy(credential, taking), clientIn(headers), () =>
    asking(application, credential, send, health, taking),
  );

/** Who is reading a page, off the one thing a browser sends on a plain navigation. */
export const whoIsLooking = async (
  application: Application | undefined,
  headers: Headers,
  send: typeof fetch = fetch,
  now: number = Date.now(),
  health: Health<InstanceFailure> = theInstanceHealth,
  sessions?: Sessions,
  rationing: Rationing = theRationing,
): Promise<Viewing | undefined> => {
  const reference = referenceSent(headers);

  if (application === undefined || reference === undefined) return undefined;

  const held = await (sessions ?? theStore()).held(reference, now);

  if (held === undefined) return undefined;

  return whoseSessionItIs(application, held, send, health, rationing);
};

export const whoIsSending = async (
  application: Application | undefined,
  headers: Headers,
  send: typeof fetch = fetch,
  health: Health<InstanceFailure> = theInstanceHealth,
  rationing: Rationing = theRationing,
): Promise<Viewing | undefined | Rationed> => {
  const presented = credentialPresented(headers.get('authorization'));

  if (application === undefined || presented === undefined) return undefined;

  return whoPresentsIt(application, presented, headers, send, health, PUBLISHING, rationing);
};

export const theirOwnPage = (
  looking: Viewing | undefined,
  subject: { readonly id: string },
  provenance: Provenance,
): boolean =>
  looking !== undefined &&
  accountIn(subject.id) === looking.viewer.id &&
  sameInstance(provenance.instanceUrl, looking.instanceUrl);
