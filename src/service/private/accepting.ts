import { z } from 'zod';
import { checkPublishedData, fromReport, type PublishedData } from '~/cli/published_data';
import { isYear } from '~/shared/years';
import type { PrivateRefusal } from '../logging/events';
import { log } from '../logging/serviceLog';
import type { Accepting } from '../publish/accepting';
import { whyImpossible } from '../publish/impossible';
import { accountIn } from '../serving/viewing';
import { sessionOf } from '../session/signing';
import { A_REPORT, refused, refusedUnread } from '../writing/admitting';
import { joined, publicPart, same } from './part';
import type { PrivateWork } from './work';

const sentPartSchema = z
  .object({
    kind: z.literal('private part'),
    year: z.string().refine(isYear),
    account: z.number(),
    part: z.record(z.string(), z.unknown()),
  })
  .strict();

const GATHER_IT_AGAIN = 'Gather it again on the revision this service runs, and send that.';

const refusing = (reason: PrivateRefusal, status: number, why: string): Response => {
  log.write('Private part refused', { reason });
  return refused(status, why);
};

export const acceptedPart = async (
  request: Request,
  wiring: Accepting & { readonly privateWork: PrivateWork },
): Promise<Response> => {
  const unread = refusedUnread(request, A_REPORT);

  if (unread !== undefined) return unread;

  const { store, privateWork, now = Date.now() } = wiring;
  const session = await sessionOf(request, { application: undefined, ...wiring, sessions: store });

  if (session === undefined) return refusing('no credential', 401, 'Sign in as the account this private work is of.');
  if (session === 'unanswered') return refusing('instance unanswered', 503, 'The instance did not answer.');

  const sender = session.looking;
  const sent = sentPartSchema.safeParse(await request.json().catch(() => undefined));

  if (!sent.success) {
    return refusing('unreadable', 400, 'Private work is sent as a kind, a year, an account and a part.');
  }

  const { year, account, part } = sent.data;

  if (account !== sender.viewer.id) {
    return refusing(
      'another account',
      403,
      'Only the subject may send their private work: this part is of another account.',
    );
  }

  const stored = await store.find(sender.viewer.username, year);

  if (stored === undefined || accountIn(stored.subjectId) !== sender.viewer.id) {
    return refusing(
      'no public report',
      409,
      'Private work is added to a public report: gather your public work of that year first.',
    );
  }

  const report = joined(stored.report, part);
  const checked = await checkPublishedData(fromReport(report, 'the private part sent to this service'));

  if (!checked.success || !same(publicPart(report as PublishedData), stored.report)) {
    return refusing('more than private work', 422, `That part carries more than private work. ${GATHER_IT_AGAIN}`);
  }
  const impossible = whyImpossible(checked.data, Number(year), sender, now);

  if (impossible !== undefined) {
    return refusing(
      impossible,
      422,
      `That part holds a record from outside its year or its instance. ${GATHER_IT_AGAIN}`,
    );
  }

  await privateWork.save({ account, year, part });
  log.write('Private part accepted', { year });

  return Response.json({ url: `/${stored.username}/${year}` }, { headers: { 'cache-control': 'no-store' } });
};
