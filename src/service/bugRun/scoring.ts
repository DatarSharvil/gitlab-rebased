import { z } from 'zod';
import { BUILD_TAG, MOST_STEPS, replay, unpackLog } from '~/web/sideQuest/bugRun/world';
import type { Events } from '../logging/events';
import { log } from '../logging/serviceLog';
import { ASKED_TOO_OFTEN, RATIONED, theRationing } from '../serving/rationing';
import { newestArchetypeOf, type Reports } from '../serving/reports';
import type { Store } from '../serving/store';
import { subjectIdOf } from '../serving/viewing';
import { type Signing, sessionOf } from '../session/signing';
import { A_ROUND, refused, refusedUnread } from '../writing/admitting';

export interface Scoring extends Signing {
  readonly store: Pick<Store, 'addressesOf' | 'bestOf' | 'keepBest'>;
  readonly reports: Pick<Reports, 'pageFor'>;
}

const NO_STORE = { 'cache-control': 'no-store' };

const NOT_KEPT = 'This round was not kept.';

const roundSchema = z.object({ seed: z.number().int(), build: z.string(), log: z.string() }).strict();

const refusing = (reason: Events['Bug run round refused']['reason'], status = 400, refusal = NOT_KEPT) => {
  log.write('Bug run round refused', { reason });
  return refused(status, refusal);
};

export const keepARound = async (request: Request, deps: Scoring): Promise<Response> => {
  const session = await sessionOf(request, deps);

  if (session === undefined) return refused(401, 'Sign in for a round to reach the board.');
  if (session === 'unanswered') return refused(503, 'The instance did not say who is signed in. Ask again later.');

  const unread = refusedUnread(request, A_ROUND);

  if (unread !== undefined) return unread;

  const sent = roundSchema.safeParse(await request.json().catch(() => undefined));
  const played = sent.success ? unpackLog(sent.data.log) : undefined;

  if (!sent.success || played === undefined) return refusing('unreadable');

  const { seed, build } = sent.data;
  const lastStep = played.at(-1)?.[0] ?? -1;

  if (build !== BUILD_TAG) return refusing('another build');
  if (lastStep >= MOST_STEPS) return refusing('too long');

  const { instanceUrl, viewer } = session.looking;

  if ((deps.rationing ?? theRationing).replaying(`${instanceUrl} ${viewer.id}`) === RATIONED) {
    return refusing('rationed', 429, ASKED_TOO_OFTEN);
  }

  const { score, ended, steps } = replay(seed, played);

  if (ended === null || lastStep >= steps) return refusing('disagrees');

  const subjectId = subjectIdOf(viewer.id);
  const best = await deps.store.bestOf(subjectId);
  let kept = false;

  if (score > (best?.score ?? 0)) {
    const archetype = await newestArchetypeOf(subjectId, deps.store, deps.reports);
    const reachedAt = deps.now ?? Date.now();

    kept = await deps.store.keepBest({ subjectId, username: viewer.username, score, reachedAt, archetype });
    if (kept) log.write('Bug run best kept', { score });
  }

  return Response.json({ kept }, { headers: NO_STORE });
};
