import { type PublishedData, reportFrom } from '~/cli/published_files';
import { GATHERED_PATH, type Told } from '~/shared/gatherEndings';
import { answerSchema, PUBLISH_PATH } from '~/shared/publishing';
import type { Run } from './shelf';

const AS_JSON = { 'content-type': 'application/json' };

export const tellTheService = async (told: Told, send: typeof fetch = fetch): Promise<void> => {
  await send(GATHERED_PATH, { method: 'POST', headers: AS_JSON, body: JSON.stringify(told) }).catch(() => undefined);
};

export const reportIn = (run: Run): PublishedData | undefined =>
  reportFrom(run.arrivals.map(({ name, records }) => [name, records]));

export const sendReport = async (run: Run, send: typeof fetch = fetch): Promise<string> => {
  const report = reportIn(run);

  if (report === undefined) {
    throw new Error('This gather is a record set short, so there is no whole report to send');
  }

  const answer = await send(PUBLISH_PATH, {
    method: 'POST',
    headers: AS_JSON,
    body: JSON.stringify({ instanceUrl: run.instanceUrl, year: String(run.year), report }),
  });
  const read = answerSchema.safeParse(await answer.json().catch(() => undefined));

  if (!read.success) {
    throw new Error(`The service answered ${answer.status} in a shape this page does not recognise`);
  }
  if ('refused' in read.data) throw new Error(read.data.refused);

  return read.data.url;
};
