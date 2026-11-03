import { type Application, credentialPresented, revokeAuthorisation } from '../authorising/authorisation';
import type { Seated } from '../authorising/session';
import { type Health, type InstanceFailure, theInstanceHealth } from '../logging/health';
import { ASKED_TOO_OFTEN, RATIONED, type Rationing, theRationing } from '../serving/rationing';
import type { Sessions } from '../serving/store';
import { ANSWER_WITHIN_MS, subjectIdOf, type Viewing, whoPresentsIt, whoseSessionItIs } from '../serving/viewing';
import { endedCookie, referenceSent, sessionCookie } from './jar';

export interface Signing {
  readonly application: Application | undefined;
  readonly sessions: Sessions;
  readonly send?: typeof fetch;
  readonly now?: number;
  readonly health?: Health<InstanceFailure>;
  readonly rationing?: Rationing;
}

const A_DAY_SECONDS = 86_400;

const SECONDS = 1000;

const NO_STORE = { 'cache-control': 'no-store' };

const refused = (status: number, refusal: string): Response =>
  Response.json({ refused: refusal }, { status, headers: NO_STORE });

const answered = (status: number): Response => new Response(null, { status, headers: NO_STORE });

const lasting = (looking: { readonly secondsLeft: number | null }): number =>
  Math.min(looking.secondsLeft ?? A_DAY_SECONDS, A_DAY_SECONDS);

const withinDeadline =
  (send: typeof fetch): typeof fetch =>
  (input, init) =>
    send(input, { ...init, signal: AbortSignal.timeout(ANSWER_WITHIN_MS) });

export const signIn = async (request: Request, signing: Signing): Promise<Response> => {
  const {
    application,
    sessions,
    send = fetch,
    now = Date.now(),
    health = theInstanceHealth,
    rationing = theRationing,
  } = signing;

  if (application === undefined) return refused(404, 'This GitLab Rebased offers no sign-in.');

  const presented = credentialPresented(request.headers.get('authorization'));
  if (presented === undefined) return refused(401, 'Present the credential the instance issued.');

  const looking = await whoPresentsIt(application, presented, request.headers, send, health, rationing);

  if (looking === RATIONED) return refused(429, ASKED_TOO_OFTEN);
  if (looking === undefined || lasting(looking) <= 0) {
    return refused(401, 'The instance does not answer for that credential as one it issued to this application.');
  }

  const expiresIn = lasting(looking);

  const replaced = referenceSent(request.headers);

  if (replaced !== undefined) await sessions.end(replaced, now);

  const expiresAt = now + expiresIn * SECONDS;
  const reference = await sessions.open({ ...presented, expiresAt });
  await sessions.came(subjectIdOf(looking.viewer.id), 'signed in', now);
  const seated: Seated = { viewer: looking.viewer, expiresIn };

  return Response.json(seated, {
    headers: { ...NO_STORE, 'set-cookie': sessionCookie(reference, expiresIn) },
  });
};

export const sessionOf = async (
  request: Request,
  {
    application,
    sessions,
    send = fetch,
    now = Date.now(),
    health = theInstanceHealth,
    rationing = theRationing,
  }: Signing,
  { afresh }: { readonly afresh?: boolean } = {},
): Promise<{ reference: string; expiresAt: number; looking: Viewing } | undefined | 'unanswered'> => {
  const reference = referenceSent(request.headers);
  const held = reference === undefined ? undefined : await sessions.held(reference, now);

  if (application === undefined || reference === undefined || held === undefined) return undefined;

  const looking = await whoseSessionItIs(application, held, send, health, rationing, afresh);

  return looking === undefined ? 'unanswered' : { reference, expiresAt: held.expiresAt, looking };
};

export const whoIsSignedIn = async (request: Request, signing: Signing): Promise<Response> => {
  const session = await sessionOf(request, signing);

  if (session === undefined) return answered(204);
  if (session === 'unanswered') return answered(503);

  const seated: Seated = {
    viewer: session.looking.viewer,
    expiresIn: (session.expiresAt - (signing.now ?? Date.now())) / SECONDS,
  };

  return Response.json(seated, { headers: NO_STORE });
};

export const signOut = async (
  request: Request,
  { application, sessions, send = fetch, now = Date.now() }: Signing,
): Promise<Response> => {
  const reference = referenceSent(request.headers);
  const ended = reference === undefined ? undefined : await sessions.end(reference, now);

  if (ended !== undefined && application !== undefined) {
    await revokeAuthorisation(application, ended, withinDeadline(send));
  }

  return new Response(null, { status: 204, headers: { ...NO_STORE, 'set-cookie': endedCookie() } });
};
