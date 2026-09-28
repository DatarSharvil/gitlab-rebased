import {
  type Application,
  type Credential,
  credentialPresented,
  type Viewer,
  whoHolds,
} from '../authorising/authorisation';
import { type Health, type InstanceFailure, theInstanceHealth } from '../logging/health';
import { referenceSent } from '../session/jar';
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

export const whoseItIs = async (
  application: Application,
  credential: Credential,
  send: typeof fetch,
  health: Health<InstanceFailure>,
): Promise<Viewing | undefined> => {
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), ANSWER_WITHIN_MS);
  let answered: number | undefined;

  try {
    const viewer = await whoHolds(application, credential, async (input, init) => {
      const response = await send(input, { ...init, signal: deadline.signal });

      answered = response.status;
      return response;
    });

    health.answered();
    return { instanceUrl: application.instanceUrl, viewer };
  } catch {
    if (deadline.signal.aborted) health.failed('timeout');
    else if (answered === undefined) health.failed('network');
    else if (answered >= SERVER_ERROR) health.failed('status');
    else health.answered();
    return undefined;
  } finally {
    clearTimeout(timer);
  }
};

/** Who is reading a page, off the one thing a browser sends on a plain navigation. */
export const whoIsLooking = async (
  application: Application | undefined,
  headers: Headers,
  send: typeof fetch = fetch,
  now: number = Date.now(),
  health: Health<InstanceFailure> = theInstanceHealth,
  sessions?: Sessions,
): Promise<Viewing | undefined> => {
  const reference = referenceSent(headers);

  if (application === undefined || reference === undefined) return undefined;

  const held = await (sessions ?? theStore()).held(reference, now);

  if (held === undefined) return undefined;

  return whoseItIs(application, held, send, health);
};

export const whoIsSending = async (
  application: Application | undefined,
  headers: Headers,
  send: typeof fetch = fetch,
  health: Health<InstanceFailure> = theInstanceHealth,
): Promise<Viewing | undefined> => {
  const presented = credentialPresented(headers.get('authorization'));

  if (application === undefined || presented === undefined) return undefined;

  return whoseItIs(application, presented, send, health);
};

export const theirOwnPage = (
  looking: Viewing | undefined,
  subject: { readonly id: string },
  provenance: Provenance,
): boolean =>
  looking !== undefined &&
  accountIn(subject.id) === looking.viewer.id &&
  sameInstance(provenance.instanceUrl, looking.instanceUrl);
