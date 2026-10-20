import type { PublicReport } from '~/service/serving/publicReport';
import { reportsIn } from '~/service/serving/reports';
import { openStore, type Provenance, type StoredReport } from '~/service/serving/store';
import { subject, year } from './served_pages';

interface ReAddressed {
  readonly account: number;
  readonly username: string;
  readonly years: string[];
  readonly provenance?: Provenance;
}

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
    const report = seeded.report as PublicReport;
    const readdressed = { ...report, user_info: { ...report.user_info, id: `gid://gitlab/User/${account}`, username } };

    for (const year of years) await reportsIn(store).save(readdressed, year, provenance ?? seeded.provenance);
  } finally {
    await store.close();
  }
};
