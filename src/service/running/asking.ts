import { z } from 'zod';
import type { ReportStore } from '../serving/store';
import { subjectIdOf } from '../serving/viewing';
import { referenceSent } from '../session/jar';
import { type Signing, sessionOf } from '../session/signing';
import { A_YEAR, refused, refusedUnread } from '../writing/admitting';
import type { RunQueue } from './queue';

export interface Asking extends Signing {
  readonly queue: RunQueue | undefined;
  readonly reports: Pick<ReportStore, 'find'>;
}

const NO_STORE = { 'cache-control': 'no-store' };

const MS = 1000;

const yearSchema = (now: number) =>
  z.object({ year: z.number().int().min(1000).max(new Date(now).getUTCFullYear()), graph: z.literal(true).optional() });

export const askForARun = async (request: Request, asking: Asking): Promise<Response> => {
  const { queue, now = Date.now() } = asking;
  const session = await sessionOf(request, asking);

  if (session === undefined) return refused(401, 'Sign in to ask for a run of yourself.');
  if (session === 'unanswered') return refused(503, 'The instance did not say who is signed in. Ask again later.');
  if (queue === undefined) return refused(503, 'Runs are unavailable here: this service has no account to gather as.');

  const unread = refusedUnread(request, A_YEAR);

  if (unread !== undefined) return unread;

  const asked = yearSchema(now).safeParse(await request.json().catch(() => undefined));

  if (!asked.success) return refused(400, 'Ask for a run as {"year": <a year, up to this one>}, and its graph with "graph": true.'); // biome-ignore format: one refusal a line

  const { viewer, instanceUrl } = session.looking;
  const { year, graph } = asked.data;

  if (graph && (await asking.reports.find(viewer.username, String(year)))?.subjectId !== subjectIdOf(viewer.id)) {
    return refused(404, `The service holds no report of your ${year} to gather a graph of.`);
  }

  const state = await queue.ask({ username: viewer.username, instanceUrl, year, graph }, session.reference);

  if (state.state === 'cooling') {
    const answer = refused(429, `This year was just gathered. Ask again after ${new Date(state.until).toISOString()}.`);

    answer.headers.set('retry-after', String(Math.ceil((state.until - now) / MS)));
    return answer;
  }
  return Response.json(state, { status: 202, headers: NO_STORE });
};

export const runAsked = async (request: Request, { queue, sessions, now = Date.now() }: Asking): Promise<Response> => {
  const reference = referenceSent(request.headers);

  if (reference === undefined || (await sessions.held(reference, now)) === undefined) {
    return refused(401, 'Sign in to see a run you asked for.');
  }

  const graphOf = new URL(request.url).searchParams.get('graph') ?? undefined;
  const state = queue?.stateOf(reference, graphOf);

  return state === undefined
    ? refused(404, 'This session has asked for no run.')
    : Response.json(state, { headers: NO_STORE });
};
