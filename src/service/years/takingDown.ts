import { z } from 'zod';
import { log } from '../logging/serviceLog';
import type { RunQueue } from '../running/queue';
import { reportAt } from '../serving/reports';
import type { Store } from '../serving/store';
import { subjectIdOf } from '../serving/viewing';
import { type Signing, sessionOf } from '../session/signing';
import { A_YEAR, refused, refusedUnread } from '../writing/admitting';

export interface TakingDown extends Signing {
  readonly store: Pick<Store, 'addressesOf' | 'takeDown'>;
  readonly queue: RunQueue | undefined;
}

const NO_STORE = { 'cache-control': 'no-store' };

const yearSchema = z.object({ year: z.number().int().min(1000).max(9999) });

const signedIn = async (request: Request, deps: TakingDown, asking?: { readonly afresh: boolean }) => {
  const session = await sessionOf(request, deps, asking);

  if (session === undefined) return refused(401, 'Sign in to see and take down your own years.');
  if (session === 'unanswered') return refused(503, 'The instance did not say who is signed in. Ask again later.');
  return session.looking.viewer;
};

export const yearsYouHold = async (request: Request, deps: TakingDown): Promise<Response> => {
  const viewer = await signedIn(request, deps);

  if (viewer instanceof Response) return viewer;

  const held = await deps.store.addressesOf(subjectIdOf(viewer.id));
  const years = held.map(({ username, year, gatheredAt }) => ({ year, at: reportAt({ username, year }), gatheredAt }));

  return Response.json({ years }, { headers: NO_STORE });
};

export const takeDownAYear = async (request: Request, deps: TakingDown): Promise<Response> => {
  const viewer = await signedIn(request, deps, { afresh: true });

  if (viewer instanceof Response) return viewer;

  const unread = refusedUnread(request, A_YEAR);

  if (unread !== undefined) return unread;

  const asked = yearSchema.safeParse(await request.json().catch(() => undefined));

  if (!asked.success) return refused(400, 'Take down a year as {"year": <a year>}.');

  const year = String(asked.data.year);
  let taken = false;
  const removing = async (): Promise<void> => {
    taken = await deps.store.takeDown({ subjectId: subjectIdOf(viewer.id), username: viewer.username, year });
  };

  await (deps.queue === undefined
    ? removing()
    : deps.queue.drop({ username: viewer.username, year: asked.data.year }, removing));
  if (taken) log.write('Report taken down', { year });

  return new Response(null, { status: 204, headers: NO_STORE });
};
