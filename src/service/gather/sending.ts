import { type PublishedData, reportFrom } from '~/cli/published_files';
import { answerSchema, type Kind, PUBLISH_PATH } from '~/shared/publishing';
import { privatePart } from '../private/part';
import type { Run } from './shelf';

export const reportIn = (run: Run): PublishedData | undefined =>
  reportFrom(run.arrivals.map(({ name, records }) => [name, records]));

export const sendReport = async (
  run: Run,
  send: typeof fetch = fetch,
  kind: Kind = 'public report',
): Promise<string> => {
  const report = reportIn(run);

  if (report === undefined) {
    throw new Error('This gather is a record set short, so there is no whole report to send');
  }

  const answer = await send(PUBLISH_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(
      kind === 'private part'
        ? { kind, year: String(run.year), account: run.account, part: privatePart(report) }
        : { kind, instanceUrl: run.instanceUrl, year: String(run.year), report },
    ),
  });
  const read = answerSchema.safeParse(await answer.json().catch(() => undefined));

  if (!read.success) {
    throw new Error(`The service answered ${answer.status} in a shape this page does not recognise`);
  }
  if ('refused' in read.data) throw new Error(read.data.refused);

  return read.data.url;
};
