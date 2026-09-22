import { type RecordedRun, readFromDotEnv } from '~/cli/dot_env';
import { type PublishedSource, readPublishedData } from '~/cli/published_data';
import { storedReportWith } from '../serving/provenance';
import { type Store, type StoredReport, TOKEN_OWNERS, type TokenOwner } from '../serving/store';

/** A spelling nothing recognises reads as unsaid, and is reported beside whatever else is. */
export const ownerIn = (raw: string | undefined): TokenOwner | undefined =>
  TOKEN_OWNERS.find((owner) => owner === raw?.trim());

/** Likewise a time nothing can read: the store orders reports by this, and cannot order that. */
export const instantIn = (raw: string | undefined): string | undefined => {
  const at = new Date(raw ?? '');

  return Number.isNaN(at.getTime()) ? undefined : at.toISOString();
};

/** Where the run recorded itself, and the fields to take from the command line instead of from there. */
export interface Said {
  readonly env: string;
  readonly year?: string;
  readonly instanceUrl?: string;
  readonly gatheredAt?: string;
  readonly tokenOwner?: TokenOwner;
}

const recordedIn = (file: string): Promise<RecordedRun> =>
  readFromDotEnv(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return {};
    throw error;
  });

export const loadReport = async (said: Said, from: PublishedSource, opening: () => Store): Promise<StoredReport> => {
  const recorded = await recordedIn(said.env);
  const stated = {
    year: said.year ?? recorded.year,
    instanceUrl: said.instanceUrl ?? recorded.instanceUrl,
    gatheredAt: said.gatheredAt ?? instantIn(recorded.gatheredAt),
    tokenOwner: said.tokenOwner ?? ownerIn(recorded.tokenOwner),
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
  type Stated = { [Name in keyof typeof stated]: NonNullable<(typeof stated)[Name]> };

  const { year, ...provenance } = stated as Stated;
  const stored = storedReportWith(await readPublishedData(from), year, provenance);
  const into = opening();

  await into.save(stored).finally(() => into.close());
  return stored;
};
