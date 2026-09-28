import { openStore, type Provenance, type StoredReport } from '~/service/serving/store';
import { subject, year } from './served_pages';

export interface ReAddressed {
  /** The account it becomes about. An account number is the instance's own numbering of one. */
  readonly account: number;
  readonly username: string;
  /** A row is keyed on the account and the year, so each of these is a row rather than a race for one. */
  readonly years: string[];
  /** What the run that wrote it recorded, which for a re-addressed report is the spec's to state. */
  readonly provenance?: Provenance;
}

/** One the seed left, whichever comes first: a spec re-addressing one wants any of them. */
export const aSeededReport = async (): Promise<StoredReport> => {
  const store = openStore();

  try {
    const [first] = await store.list();

    if (first === undefined) throw new Error('the store holds no report — run `pnpm store:seed` first');
    const held = await store.find(first.username, first.year);

    if (held === undefined) throw new Error(`the store lost @${first.username} ${first.year} between two reads`);
    return held;
  } finally {
    await store.close();
  }
};

/** The one the seed loaded last, which is the report the checkout's published files are. */
export const theLastLoaded = async (): Promise<StoredReport> => {
  const store = openStore();

  try {
    const [username, of] = [await subject(), year()];
    const held = await store.find(username, of);

    if (held === undefined) throw new Error(`the store holds no @${username} ${of} — run \`pnpm store:seed\` first`);
    return held;
  } finally {
    await store.close();
  }
};

export const storedAs = async (
  seeded: StoredReport,
  { account, username, years, provenance }: ReAddressed,
): Promise<void> => {
  const store = openStore();

  try {
    const report = seeded.report as { user_info: Record<string, unknown> };
    const subjectId = `gid://gitlab/User/${account}`;

    for (const year of years) {
      await store.save({
        subjectId,
        username,
        year,
        provenance: provenance ?? seeded.provenance,
        report: { ...report, user_info: { ...report.user_info, id: subjectId, username } },
      });
    }
  } finally {
    await store.close();
  }
};
