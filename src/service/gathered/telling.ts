import { toldSchema } from '~/shared/gatherEndings';
import { type Meters, theMeters } from '../metrics/meters';
import { subjectIdOf } from '../serving/viewing';
import { type Signing, sessionOf } from '../session/signing';
import { AN_ENDING, refused, refusedUnread } from '../writing/admitting';

export interface Telling extends Partial<Omit<Signing, 'sessions'>>, Pick<Signing, 'sessions'> {
  readonly meters?: Meters;
}

export const told = async (request: Request, telling: Telling): Promise<Response> => {
  const { sessions, now = Date.now(), meters = theMeters } = telling;
  const session = await sessionOf(request, { application: undefined, ...telling });

  if (session === undefined) return refused(401, 'Sign in to tell of a gather of yours.');

  const unread = refusedUnread(request, AN_ENDING);

  if (unread !== undefined) return unread;

  const said = toldSchema.safeParse(await request.json().catch(() => undefined));

  if (!said.success) return refused(400, 'That is not how a gather is told of.');

  const { state, ...ending } = said.data;

  if (state === 'started') {
    meters.started('browser');
    if (session !== 'unanswered') await sessions.came(subjectIdOf(session.looking.viewer.id), 'started', now);
  } else meters.gathered({ ...ending, where: 'browser', outcome: state });

  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};
