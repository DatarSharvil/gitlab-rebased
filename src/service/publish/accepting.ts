import { checkPublishedData, describePublishedDataFailures, fromReport, problemPaths } from '~/cli/published_data';
import { type Answered, sentReportSchema } from '~/shared/publishing';
import { usernameKey } from '~/shared/usernames';
import { type Provenance, type ReportStore, theStore } from '../serving/store';
import { accountIn, sameInstance, type Viewing } from '../serving/viewing';

/** What a sender is told, and the status it is told it under. */
export interface Answer {
  readonly status: number;
  readonly body: Answered;
}

const refusing = (status: number, why: string): Answer => ({ status, body: { refused: why } });

/** Named in a refusal, a store holding many reports and the file alone saying which this was. */
const SENT = 'the report sent to this service';

const GATHER_IT_AGAIN = 'Gather the report again on the revision this service runs, and send that.';

const WHAT_ARRIVES = 'A report is sent as an instanceUrl, a year and a report';

/**
 * A report sent from somewhere else, stored where the routes answer out of. The gate below catches
 * a buggy sender and not a hostile one, and what stands between a hostile one and somebody else's
 * address is the two checks after it — **Sent report** in `CONTEXT.md` has why.
 */
export const accepted = async (
  sent: unknown,
  sender: Viewing | undefined,
  store: ReportStore = theStore(),
  now: number = Date.now(),
): Promise<Answer> => {
  // Before anything is read: a route that checked the report first would answer whoever asked
  // about whatever they sent, which is a schema checker for anybody who wants one.
  if (sender === undefined) {
    return refusing(401, 'Present the credential of the account this report is about.');
  }

  const read = sentReportSchema.safeParse(sent);
  if (!read.success) {
    return refusing(400, `${WHAT_ARRIVES}: ${problemPaths(read.error, sent).join(', ')}`);
  }
  const { instanceUrl, year, report } = read.data;

  // An account number is one instance's numbering, so the id in a report gathered elsewhere is not
  // the account this service was answered about. Publishing from a self-managed instance into this
  // service was ruled out of scope on #201, and this is the answer that says so.
  if (!sameInstance(instanceUrl, sender.instanceUrl)) {
    return refusing(409, 'That report was gathered from another instance than this service answers for.');
  }

  const source = fromReport(report, SENT, GATHER_IT_AGAIN);
  const parse = await checkPublishedData(source);

  if (!parse.success) {
    return refusing(422, describePublishedDataFailures(parse.failures, source));
  }
  const { id, username } = parse.data.user_info;

  // The stable id and never the username in the payload: an account number cannot change hands.
  if (accountIn(id) !== sender.viewer.id) {
    return refusing(403, 'Only the subject of a report may send it: this one is about another account.');
  }
  // Not the authorisation, which is the line above. A row is found by the username and the page
  // redirects to whichever one the report claims, so a report claiming a name its subject does not
  // hold is that name squatted at somebody else's figures — and is also what a subject who renamed
  // between gathering and sending has, which is why the refusal says what to do about it.
  if (usernameKey(username) !== usernameKey(sender.viewer.username)) {
    return refusing(403, `That report is under an account name this credential does not hold. ${GATHER_IT_AGAIN}`);
  }

  const provenance: Provenance = {
    instanceUrl: sender.instanceUrl,
    // When it arrived, and not an instant the sender stated: the store orders rows on this column to
    // resolve a username two people have held, so a stated one is a sender deciding which of them.
    gatheredAt: new Date(now).toISOString(),
    // Read off the report rather than stated beside it: `privateWork` is `!publicOnly`, which is the
    // same flag that decides whose token a run says it held.
    tokenOwner: parse.data.run_capabilities.privateWork ? 'subject' : 'other',
  };

  // The parsed report rather than what arrived, so a field no schema knows about never reaches the row.
  store.save({ subjectId: id, username, year, provenance, report: parse.data });

  return { status: 200, body: { url: `/${username}/${year}` } };
};
