import { z } from 'zod';
import { FIRST_YEAR } from '../serving/firstYear';
import { subjectIdOf } from '../serving/viewing';
import { referenceSent } from '../session/jar';
import { type Signing, sessionOf } from '../session/signing';
import { A_YEAR, refused, refusedUnread } from '../writing/admitting';
import type { RunQueue } from './queue';

export interface Asking extends Signing {
  readonly queue: RunQueue | undefined;
}

const NO_STORE = { 'cache-control': 'no-store' };

const MS = 1000;

const yearSchema = (now: number) =>
  z.object({ year: z.number().int().min(FIRST_YEAR).max(new Date(now).getUTCFullYear()) });

export const askForARun = async (request: Request, asking: Asking): Promise<Response> => {
  const { queue, sessions, now = Date.now() } = asking;
  const session = await sessionOf(request, asking, { afresh: true });

  if (session === undefined) return refused(401, 'Sign in to ask for a run of yourself.');
  if (session === 'unanswered') return refused(503, 'The instance did not say who is signed in. Ask again later.');
  if (queue === undefined) return refused(503, 'Runs are unavailable here: this service has no account to gather as.');

  const unread = refusedUnread(request, A_YEAR);

  if (unread !== undefined) return unread;

  const asked = yearSchema(now).safeParse(await request.json().catch(() => undefined));

  if (!asked.success) return refused(400, `Ask for a run as {"year": <a year from ${FIRST_YEAR} up to this one>}.`);

  const { viewer, instanceUrl } = session.looking;
  const { year } = asked.data;
  const subjectId = subjectIdOf(viewer.id);
  const state = await queue.ask({ username: viewer.username, instanceUrl, year }, session.reference, subjectId);

  if (state.state === 'cooling') {
    const answer = refused(429, `This year was just gathered. Ask again after ${new Date(state.until).toISOString()}.`);

    answer.headers.set('retry-after', String(Math.ceil((state.until - now) / MS)));
    return answer;
  }
  if (state.state !== 'stopped') await sessions.came(subjectId, 'started', now);
  return Response.json(state, { status: 202, headers: NO_STORE });
};

export const runAsked = async (request: Request, { queue, sessions, now = Date.now() }: Asking): Promise<Response> => {
  const reference = referenceSent(request.headers);

  if (reference === undefined || (await sessions.held(reference, now)) === undefined) {
    return refused(401, 'Sign in to see a run you asked for.');
  }

  const state = queue?.stateOf(reference);

  return state === undefined
    ? refused(404, 'This session has asked for no run.')
    : Response.json(state, { headers: NO_STORE });
};
