import { checkPublishedData, describePublishedDataFailures, fromReport, problemPaths } from '~/cli/published_data';
import { type Answered, sentReportSchema } from '~/shared/publishing';
import { usernameKey } from '~/shared/usernames';
import type { Refusal } from '../logging/events';
import { log } from '../logging/serviceLog';
import { theMeters } from '../metrics/meters';
import { FIRST_YEAR } from '../serving/firstYear';
import { isPublic, type PublicReport, privateWorkIn, privateWorkRefused } from '../serving/publicReport';
import { RATIONED, type Rationing, theRationing } from '../serving/rationing';
import type { Reports } from '../serving/reports';
import type { Sessions } from '../serving/store';
import { accountIn, sameInstance, subjectIdOf, type Viewing } from '../serving/viewing';
import { type Signing, sessionOf } from '../session/signing';
import { A_REPORT, refusedUnread } from '../writing/admitting';
import { type Asking, type Checked, checkedAgainst, publishesChecked } from './checking';
import { type Impossibility, whyImpossible } from './impossible';

export interface Answer {
  readonly status: number;
  readonly body: Answered;
}

const refusing = (reason: Refusal, status: number, why: string): Answer => {
  log.write('Report refused', { reason });
  theMeters.sent(reason);
  return { status, body: { refused: why } };
};

const SENT = 'the report sent to this service';

const GATHER_IT_AGAIN = 'Gather the report again on the revision this service runs, and send that.';

const IMPOSSIBLE: Record<Impossibility, string> = {
  'before the first year': `That report is of a year before ${FIRST_YEAR}, the first this service takes.`,
  'impossible year': 'That report is of a year this account could not have worked in.',
  'outside its year': `That report holds a record from outside the year it is of. ${GATHER_IT_AGAIN}`,
  'another address': `That report links a record somewhere other than the instance's address for it. ${GATHER_IT_AGAIN}`,
};

const WHAT_ARRIVES = 'A report is sent as an instanceUrl, a year and a report';

const SENT_TOO_LATELY =
  'A report from this account is still being checked, or was accepted within the last ten minutes. Send it again later.';

export const accepted = async (
  read: () => Promise<unknown>,
  sender: Viewing | undefined | 'unanswered',
  reports: Reports,
  now: number = Date.now(),
  serviceAccount: () => Promise<Asking | undefined> = async () => undefined,
  env?: Record<string, string | undefined>,
  rationing: Rationing = theRationing,
): Promise<Answer> => {
  if (sender === undefined) return refusing('no credential', 401, 'Sign in as the account this report is about.');
  if (sender === 'unanswered') return refusing('instance unanswered', 503, 'The instance did not answer.');

  const publishing = rationing.publishing(`${sender.instanceUrl} ${sender.viewer.id}`);

  if (publishing === RATIONED) return refusing('cooling down', 429, SENT_TOO_LATELY);

  let answer: Answer | undefined;

  try {
    answer = await judged(read, sender, reports, now, serviceAccount, env);
    return answer;
  } finally {
    if (answer?.status === 200) publishing.accepted();
    else publishing.refused();
  }
};

const judged = async (
  read: () => Promise<unknown>,
  sender: Viewing,
  reports: Reports,
  now: number,
  serviceAccount: () => Promise<Asking | undefined>,
  env: Record<string, string | undefined> | undefined,
): Promise<Answer> => {
  const sent = await read();
  const envelope = sentReportSchema.safeParse(sent);
  if (!envelope.success) {
    return refusing('unreadable', 400, `${WHAT_ARRIVES}: ${problemPaths(envelope.error, sent).join(', ')}`);
  }
  const { instanceUrl, year, report } = envelope.data;

  if (!sameInstance(instanceUrl, sender.instanceUrl)) {
    return refusing(
      'another instance',
      409,
      'That report was gathered from another instance than this service answers for.',
    );
  }

  const source = fromReport(report, SENT, GATHER_IT_AGAIN);
  const parse = await checkPublishedData(source);

  if (!parse.success) {
    return refusing('failed checks', 422, describePublishedDataFailures(parse.failures, source));
  }
  const { id, username } = parse.data.user_info;

  // The stable id and never the username in the payload: an account number cannot change hands.
  if (accountIn(id) !== sender.viewer.id) {
    return refusing(
      'another account',
      403,
      'Only the subject of a report may send it: this one is about another account.',
    );
  }
  if (usernameKey(username) !== usernameKey(sender.viewer.username)) {
    return refusing(
      'another name',
      403,
      `That report is under an account name this credential does not hold. ${GATHER_IT_AGAIN}`,
    );
  }

  if (!isPublic(parse.data)) {
    return refusing(
      'private work',
      422,
      `${privateWorkRefused('that report', privateWorkIn(parse.data))} Gather your public work alone, and send that.`,
    );
  }

  const impossible = whyImpossible(parse.data, Number(year), sender, now);

  if (impossible !== undefined) return refusing(impossible, 422, IMPOSSIBLE[impossible]);

  let vouched: PublicReport = parse.data;
  let requests = 0;

  if (publishesChecked(env)) {
    const account = await serviceAccount();

    if (account === undefined) {
      return refusing('no service account', 503, 'The publish check cannot run here: there is no account to ask as.');
    }
    let checked: Checked;

    try {
      checked = await checkedAgainst(account, sender, parse.data, Number(year));
    } catch {
      return refusing('instance unanswered', 502, 'The instance did not answer for that report. Send it again later.');
    }
    if ('refused' in checked) {
      return refusing(checked.refused, 422, `That report is not as the instance returns it. ${GATHER_IT_AGAIN}`);
    }
    vouched = checked.report;
    requests = checked.requests;
  }

  await reports.save(vouched, year, { instanceUrl: sender.instanceUrl, gatheredAt: new Date(now).toISOString() });
  log.write('Report accepted', { year, requests });
  theMeters.sent('accepted');

  return { status: 200, body: { url: `/${username}/${year}` } };
};

export interface Accepting extends Partial<Omit<Signing, 'sessions'>> {
  readonly sessions: Sessions;
  readonly reports: Reports;
  readonly serviceAccount?: () => Promise<Asking | undefined>;
}

export const acceptedFrom = async (request: Request, accepting: Accepting): Promise<Response> => {
  const unread = refusedUnread(request, A_REPORT);

  if (unread !== undefined) return unread;

  const { sessions, reports, now = Date.now(), serviceAccount, rationing } = accepting;
  const session = await sessionOf(request, { application: undefined, ...accepting }, { afresh: true });
  const { status, body } = await accepted(
    () => request.json().catch(() => undefined),
    typeof session === 'object' ? session.looking : session,
    reports,
    now,
    serviceAccount,
    undefined,
    rationing,
  );

  if (status === 200 && typeof session === 'object') {
    await sessions.came(subjectIdOf(session.looking.viewer.id), 'published', now);
  }

  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
};
