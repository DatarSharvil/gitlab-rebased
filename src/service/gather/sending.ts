import { type PublishedData, reportFrom } from '~/cli/published_files';
import { answerSchema, PUBLISH_PATH } from '~/shared/publishing';
import { type Credential, presenting } from '../authorising/authorisation';
import type { Run } from './shelf';

export const reportIn = (run: Run): PublishedData | undefined =>
  reportFrom(run.arrivals.map(({ name, records }) => [name, records]));

export const sendReport = async (run: Run, credential: Credential, send: typeof fetch = fetch): Promise<string> => {
  const report = reportIn(run);

  if (report === undefined) {
    throw new Error('This gather is a record set short, so there is no whole report to send');
  }

  const answer = await send(PUBLISH_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...presenting(credential) },
    body: JSON.stringify({ instanceUrl: run.instanceUrl, year: String(run.year), report }),
  });
  const read = answerSchema.safeParse(await answer.json().catch(() => undefined));

  if (!read.success) {
    throw new Error(`The service answered ${answer.status} in a shape this page does not recognise`);
  }
  if ('refused' in read.data) throw new Error(read.data.refused);

  return read.data.url;
};
