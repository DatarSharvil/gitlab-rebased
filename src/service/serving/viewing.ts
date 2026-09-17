import { type Application, type Credential, credentialPresented, type Viewer, whoHolds } from '../authorising/authorisation'; // prettier-ignore
import { authorisationSent } from '../authorising/browser';
import type { Provenance } from './store';

/**
 * Who is looking, and where that was answered. Both halves, because an account number is an
 * instance's own: user 42 on one instance is nobody in particular on another, and the store holds
 * reports gathered from more than one.
 */
export interface Viewing {
  readonly instanceUrl: string;
  readonly viewer: Viewer;
}

/** One person's global id and nothing else — not a group's, and not a username. */
const A_SUBJECT_ID = /^gid:\/\/gitlab\/User\/(\d+)$/;

/**
 * A page is rendered per request and the instance is asked on each, so an instance that accepts a
 * connection and then says nothing would hold the response open for as long as it cared to.
 */
const ANSWER_WITHIN_MS = 3_000;

/** The account a report's subject is, as the instance it was gathered from numbers accounts. */
export const accountIn = (subjectId: string): number | undefined => {
  const named = A_SUBJECT_ID.exec(subjectId)?.[1];

  return named === undefined ? undefined : Number(named);
};

/** Two spellings of one instance. A run records the address it was given, a deployment the same. */
const anAddress = (instanceUrl: string): string | undefined => {
  try {
    const { origin, pathname } = new URL(instanceUrl);

    return `${origin}${pathname}`.replace(/\/+$/, '');
  } catch {
    return undefined;
  }
};

/**
 * Whether two addresses name one instance, which is what makes an account number mean anything: an
 * address that is not one names no instance, and so is not the same instance as anything.
 */
export const sameInstance = (one: string, other: string): boolean => {
  const named = anAddress(one);

  return named !== undefined && named === anAddress(other);
};

/**
 * Who the instance says a credential belongs to, or nobody. Nobody is the answer to every failure
 * here — a forged credential, an instance that refuses, cannot be reached or does not answer in
 * time — because the page is a report and the open form of it is what anyone else is served.
 */
const whoseItIs = async (
  application: Application,
  credential: Credential,
  send: typeof fetch,
): Promise<Viewing | undefined> => {
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), ANSWER_WITHIN_MS);

  try {
    const viewer = await whoHolds(application, credential, (input, init) =>
      send(input, { ...init, signal: deadline.signal }),
    );

    return { instanceUrl: application.instanceUrl, viewer };
  } catch {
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
): Promise<Viewing | undefined> => {
  const held = authorisationSent(headers.get('cookie') ?? undefined, now);

  // Nothing is asked of an instance the deployment did not register: a cookie left over from one
  // that has since dropped its registration would send a bearer token wherever this guessed.
  if (application === undefined || held === undefined) return undefined;

  return whoseItIs(application, held, send);
};

/**
 * Who is sending something, which is a credential presented rather than a cookie carried. A cookie
 * is what a browser sends whoever asked it to, so a route authorised by one is a route another site
 * can have a reader's browser reach — and this one writes to the store.
 */
export const whoIsSending = async (
  application: Application | undefined,
  headers: Headers,
  send: typeof fetch = fetch,
): Promise<Viewing | undefined> => {
  const presented = credentialPresented(headers.get('authorization'));

  if (application === undefined || presented === undefined) return undefined;

  return whoseItIs(application, presented, send);
};

/**
 * Whether the person looking is the person the page is about. The subject arrives as its id alone,
 * so there is no username here to compare: one can be released and re-registered, and comparing
 * those hands whoever holds it next the figures of whoever held it before.
 */
export const theirOwnPage = (
  looking: Viewing | undefined,
  subject: { readonly id: string },
  provenance: Provenance,
): boolean =>
  looking !== undefined &&
  accountIn(subject.id) === looking.viewer.id &&
  sameInstance(provenance.instanceUrl, looking.instanceUrl);
