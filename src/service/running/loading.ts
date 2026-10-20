import { type RecordedRun, readFromDotEnv } from '~/cli/dot_env';
import { type PublishedSource, readPublishedData } from '~/cli/published_data';
import { publicReport } from '../serving/publicReport';
import { reportsIn } from '../serving/reports';
import type { Provenance, Store } from '../serving/store';

export const instantIn = (raw: string | undefined): string | undefined => {
  const at = new Date(raw ?? '');

  return Number.isNaN(at.getTime()) ? undefined : at.toISOString();
};

export interface Said {
  readonly env: string;
  readonly year?: string;
  readonly instanceUrl?: string;
  readonly gatheredAt?: string;
}

const recordedIn = (file: string): Promise<RecordedRun> =>
  readFromDotEnv(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return {};
    throw error;
  });

interface Stated extends Provenance {
  readonly year: string;
}

export const loadReport = async (said: Said, from: PublishedSource, opening: () => Store): Promise<Stated> => {
  const recorded = await recordedIn(said.env);
  const stated = {
    year: said.year ?? recorded.year,
    instanceUrl: said.instanceUrl ?? recorded.instanceUrl,
    gatheredAt: said.gatheredAt ?? instantIn(recorded.gatheredAt),
  };

  const missing = Object.entries(stated)
    .filter(([, value]) => !value)
    .map(([name]) => name);

  if (missing.length > 0) {
    throw new Error(
      `No ${missing.join(', ')} for this report: ${said.env} does not say it, and neither did the command line.`,
    );
  }

  /** What an empty `missing` means, which the compiler cannot read off a list built at runtime. */
  const { year, ...provenance } = stated as Stated;
  const report = publicReport(await readPublishedData(from), from.at);
  const into = opening();

  await reportsIn(into)
    .save(report, year, provenance)
    .finally(() => into.close());
  return { year, ...provenance };
};
