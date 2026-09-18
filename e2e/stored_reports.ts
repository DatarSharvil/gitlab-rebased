import { openStore, type Provenance, type StoredReport } from '~/service/serving/store';

/**
 * What a spec puts in the store to have a page to ask for, where what it turns on is something no
 * seeded report has: another year of one subject, or a report gathered from another instance. A
 * whole report either way, because the seed is where a whole one comes from.
 */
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
export const aSeededReport = (): StoredReport => {
  const store = openStore();

  try {
    const [first] = store.list();

    if (first === undefined) throw new Error('the store holds no report — run `pnpm store:seed` first');
    const held = store.find(first.username, first.year);

    if (held === undefined) throw new Error(`the store lost @${first.username} ${first.year} between two reads`);
    return held;
  } finally {
    store.close();
  }
};

/**
 * That report under another name, in the store the other specs read: which subject a report is
 * about is `user_info`, so re-addressing one is those two fields and the row that carries them.
 * Under names nothing else uses, so what every spec says about every report the store holds stays
 * true of these.
 */
export const storedAs = (seeded: StoredReport, { account, username, years, provenance }: ReAddressed): void => {
  const store = openStore();

  try {
    const report = seeded.report as { user_info: Record<string, unknown> };
    const subjectId = `gid://gitlab/User/${account}`;

    for (const year of years) {
      store.save({
        subjectId,
        username,
        year,
        provenance: provenance ?? seeded.provenance,
        report: { ...report, user_info: { ...report.user_info, id: subjectId, username } },
      });
    }
  } finally {
    store.close();
  }
};
