import { rm } from 'node:fs/promises';
import path from 'node:path';
import { PASSWORD_FIELD, UNLOCK_PATH } from '~/shared/gating';
import { pulledSchema, REPORT_FILE } from '~/shared/pulling';
import { saveToDotEnv } from './dot_env';
import { fromReport, PUBLISHED_DATA_DIR, PUBLISHED_FILES, readPublishedData } from './published_data';
import type { Logger } from './run/logger';
import { toDirectory } from './run/sink';

export interface Pulling {
  readonly from: string;
  readonly username: string;
  readonly year: number;
  readonly gate?: string;
  readonly fetch?: typeof fetch;
  readonly logger: Logger;
}

const REDIRECTS_FOLLOWED = 3;

const gateCookie = async ({ from, gate, fetch: fetching = fetch }: Pulling): Promise<string> => {
  if (gate === undefined) {
    throw new Error(`${from} is behind a gate: pass its password with --gate, or set REBASED_GATE_PASSWORD`);
  }

  const answered = await fetching(new URL(UNLOCK_PATH, from), {
    method: 'POST',
    body: new URLSearchParams({ [PASSWORD_FIELD]: gate }),
    redirect: 'manual',
  });
  const cookie = answered.headers.get('set-cookie')?.split(';')[0];

  if (cookie === undefined) throw new Error(`${from} refused the gate password`);
  return cookie;
};

const answerAt = async (pulling: Pulling, address: URL, cookie?: string): Promise<Response | undefined> => {
  const { from, fetch: fetching = fetch } = pulling;
  let at = address;

  for (let followed = 0; followed <= REDIRECTS_FOLLOWED; followed += 1) {
    const answered = await fetching(at, { redirect: 'manual', headers: cookie === undefined ? {} : { cookie } });
    const location = answered.headers.get('location');

    if (location === null || answered.status < 300 || answered.status >= 400) return answered;
    at = new URL(location, at);
    if (at.origin !== address.origin)
      throw new Error(`${from} redirected ${address.pathname} to another origin, ${at.origin}`);
    if (at.pathname === UNLOCK_PATH) return undefined;
  }
  throw new Error(`${from} redirected ${address.pathname} more than ${REDIRECTS_FOLLOWED} times`);
};

export const pullReport = async (pulling: Pulling): Promise<void> => {
  const { from, username, year, logger } = pulling;
  const address = new URL(`/${encodeURIComponent(username)}/${year}/${REPORT_FILE}`, from);
  const answered = (await answerAt(pulling, address)) ?? (await answerAt(pulling, address, await gateCookie(pulling)));

  if (answered === undefined) throw new Error(`${from} refused the gate password`);
  if (answered.status === 404) throw new Error(`${from} holds no public report of ${username} for ${year}`);
  if (!answered.ok) throw new Error(`${address} answered ${answered.status}`);

  const pulled = pulledSchema.safeParse(await answered.json().catch(() => undefined));

  if (!pulled.success) throw new Error(`${address} answered with something that is not a report`);
  const { instanceUrl, gatheredAt, report } = pulled.data;
  const data = await readPublishedData(
    fromReport(report, address.href, 'Update this checkout to the revision the service runs.'),
  );
  const sink = toDirectory(PUBLISHED_DATA_DIR);

  for (const file of PUBLISHED_FILES) {
    const records = data[file];

    if (records === undefined) await rm(path.join(PUBLISHED_DATA_DIR, `${file}.json`), { force: true });
    else await sink.write(file, records);
  }
  await saveToDotEnv({ instanceUrl, year }, logger, gatheredAt);
  logger.success(`Pulled the report of ${year} into ${PUBLISHED_DATA_DIR}`);
};
