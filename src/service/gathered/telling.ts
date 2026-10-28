import { toldSchema } from '~/shared/gatherEndings';
import { type Meters, theMeters } from '../metrics/meters';
import type { Sessions } from '../serving/store';
import { referenceSent } from '../session/jar';
import { AN_ENDING, refused, refusedUnread } from '../writing/admitting';

export interface Telling {
  readonly sessions: Pick<Sessions, 'held'>;
  readonly now?: number;
  readonly meters?: Meters;
}

export const told = async (
  request: Request,
  { sessions, now = Date.now(), meters = theMeters }: Telling,
): Promise<Response> => {
  const reference = referenceSent(request.headers);

  if (reference === undefined || (await sessions.held(reference, now)) === undefined) {
    return refused(401, 'Sign in to tell of a gather of yours.');
  }

  const unread = refusedUnread(request, AN_ENDING);

  if (unread !== undefined) return unread;

  const said = toldSchema.safeParse(await request.json().catch(() => undefined));

  if (!said.success) return refused(400, 'That is not how a gather is told of.');

  const { state, ...ending } = said.data;

  if (state === 'started') meters.started('browser');
  else meters.gathered({ ...ending, where: 'browser', outcome: state });

  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};
