import { z } from 'zod';
import {
  type Application,
  authorisationSchema,
  type Credential,
  credentialPresented,
  revokeAuthorisation,
  sameCredential,
} from '../authorising/authorisation';
import type { Seated } from '../authorising/session';
import { type Health, type InstanceFailure, theInstanceHealth } from '../logging/health';
import type { Sessions } from '../serving/store';
import { ANSWER_WITHIN_MS, whoseItIs } from '../serving/viewing';
import { endedCookie, legacyEndedCookie, legacySent, referenceSent, sessionCookie } from './jar';

export interface Signing {
  readonly application: Application | undefined;
  readonly sessions: Sessions;
  readonly send?: typeof fetch;
  readonly now?: number;
  readonly health?: Health<InstanceFailure>;
}

const A_DAY_SECONDS = 86_400;

const openingSchema = z.object({ expiresIn: z.number().positive() });

const SECONDS = 1000;

const NO_STORE = { 'cache-control': 'no-store' };

const refused = (status: number, refusal: string): Response =>
  Response.json({ refused: refusal }, { status, headers: NO_STORE });

const answered = (status: number): Response => new Response(null, { status, headers: NO_STORE });

const secondsLeft = (expiresAt: number, now: number): number => (expiresAt - now) / SECONDS;

const withinDeadline =
  (send: typeof fetch): typeof fetch =>
  (input, init) =>
    send(input, { ...init, signal: AbortSignal.timeout(ANSWER_WITHIN_MS) });

const ending = async (
  reference: string | undefined,
  { application, sessions, send = fetch, now = Date.now() }: Signing,
  keeping?: Credential,
): Promise<void> => {
  const ended = reference === undefined ? undefined : await sessions.end(reference, now);

  if (ended === undefined || application === undefined) return;
  if (keeping !== undefined && sameCredential(ended, keeping)) return;
  await revokeAuthorisation(application, ended, withinDeadline(send));
};

export const signIn = async (request: Request, signing: Signing): Promise<Response> => {
  const { application, sessions, send = fetch, now = Date.now(), health = theInstanceHealth } = signing;

  if (application === undefined) return refused(404, 'This GitLab Rebased offers no sign-in.');

  const presented = credentialPresented(request.headers.get('authorization'));
  if (presented === undefined) return refused(401, 'Present the credential the instance issued.');

  const read = openingSchema.safeParse(await request.json().catch(() => undefined));
  if (!read.success) return refused(400, 'A session is opened with the expiresIn its credential was issued with.');

  const looking = await whoseItIs(application, presented, send, health);
  if (looking === undefined) return refused(401, 'The instance does not answer for that credential.');

  await ending(referenceSent(request.headers), signing, presented);

  const expiresIn = Math.min(read.data.expiresIn, A_DAY_SECONDS);
  // Postgres refuses a fraction for a bigint column.
  const expiresAt = Math.floor(now + expiresIn * SECONDS);
  const reference = await sessions.open({ ...presented, expiresAt }, now);
  const seated: Seated = { viewer: looking.viewer, expiresIn: secondsLeft(expiresAt, now) };

  return Response.json(seated, {
    headers: { ...NO_STORE, 'set-cookie': sessionCookie(reference, Math.ceil(expiresIn)) },
  });
};

export const whoIsSignedIn = async (
  request: Request,
  { application, sessions, send = fetch, now = Date.now(), health = theInstanceHealth }: Signing,
): Promise<Response> => {
  const reference = referenceSent(request.headers);
  const held = reference === undefined ? undefined : await sessions.held(reference, now);

  if (application === undefined || held === undefined) return answered(204);

  const looking = await whoseItIs(application, held, send, health);

  if (looking === undefined) return answered(503);

  const seated: Seated = { viewer: looking.viewer, expiresIn: secondsLeft(held.expiresAt, now) };

  return Response.json(seated, { headers: NO_STORE });
};

export const signOut = async (request: Request, signing: Signing): Promise<Response> => {
  await ending(referenceSent(request.headers), signing);

  return new Response(null, { status: 204, headers: { ...NO_STORE, 'set-cookie': endedCookie() } });
};

const A_NAVIGATION = new Set(['GET', 'HEAD']);

export const adopting = async (request: Request, signing: Signing): Promise<Response | undefined> => {
  const { application, sessions, send = fetch, now = Date.now(), health = theInstanceHealth } = signing;
  const legacy = legacySent(request.headers);

  if (legacy === undefined || !A_NAVIGATION.has(request.method)) return undefined;

  const { pathname, search } = new URL(request.url);
  const answer = new Response(null, { status: 307, headers: { ...NO_STORE, location: `${pathname}${search}` } });
  const read = authorisationSchema.safeParse(legacy);

  answer.headers.append('set-cookie', legacyEndedCookie());
  if (application === undefined || referenceSent(request.headers) !== undefined || !read.success) return answer;
  if (read.data.expiresAt <= now) return answer;
  if ((await whoseItIs(application, read.data, send, health)) === undefined) return answer;

  const expiresAt = Math.min(read.data.expiresAt, now + A_DAY_SECONDS * SECONDS);
  const reference = await sessions.open({ ...read.data, expiresAt }, now);

  answer.headers.append('set-cookie', sessionCookie(reference, Math.ceil(secondsLeft(expiresAt, now))));
  return answer;
};
