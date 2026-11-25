import { fromReport, readPublishedData } from '~/cli/published_data';
import { type ShareCardSources, shareCardFigures } from '~/web/figures/shareCard';
import type { ArchetypeKey } from '~/web/index/archetype';
import { PAGE_DATA, type PageData, type PagePath } from '~/web/projections/pageData';
import { type PublicReport, publicReport } from './publicReport';
import { type Pages, type Provenance, type ReportAddress, type Store, type StoredPage, theStore } from './store';
import { accountIn } from './viewing';

export interface Asked {
  readonly subject: string;
  readonly year: string;
  readonly page: PagePath;
}

export const reportAt = ({ username, year }: Pick<ReportAddress, 'username' | 'year'>): string =>
  `/${encodeURIComponent(username)}/${year}`;

const AN_HOUR_IN_SECONDS = 3_600;

export const CACHING = `public, max-age=0, s-maxage=${AN_HOUR_IN_SECONDS}`;

export const PAGES_VERSION = 'SKo12NxWefkT6vvR';

interface Page {
  readonly data: PageData;
}

export const pagesOf = (report: PublicReport): Pages => {
  const byPage: Record<string, Page> = Object.fromEntries(
    Object.entries(PAGE_DATA).map(([path, compute]) => [path, { data: compute(report) }]),
  );

  return { version: PAGES_VERSION, byPage };
};

export interface Served extends Page {
  readonly year: string;
  readonly provenance: Provenance;
}

type Where = Pick<Served, 'year' | 'provenance'>;

interface Again {
  readonly where: Where;
  readonly pages: Pages;
}

export type Shown = 'revealed' | 'unrevealed';

export interface Reports extends Pick<Store, 'stampOf' | 'yearsFor'> {
  save(report: PublicReport, year: string, provenance: Provenance, shown?: Shown): Promise<void>;
  pageFor(asked: Asked): Promise<Served | undefined>;
}

const computing = new Map<string, Promise<Again | undefined>>();

const computedAgain = async (found: StoredPage, store: Store): Promise<Again | undefined> => {
  const stored = await store.find(found.username, found.year);

  if (stored === undefined) return undefined;
  const { subjectId, year, provenance } = stored;
  const at = `a stored report of ${year}`;
  const pages = pagesOf(publicReport(await readPublishedData(fromReport(stored.report, at)), at));

  await store.savePages({ subjectId, year, gatheredAt: provenance.gatheredAt }, pages);
  return { where: { year, provenance }, pages };
};

const onceComputedAgain = (found: StoredPage, store: Store): Promise<Again | undefined> => {
  const key = JSON.stringify([found.subjectId, found.year, found.provenance.gatheredAt]);
  const going = computing.get(key) ?? computedAgain(found, store).finally(() => computing.delete(key));

  computing.set(key, going);
  return going;
};

const servedAs = ({ year, provenance }: Where, computed: unknown): Served => ({
  year,
  provenance,
  ...(computed as Page),
});

export const reportsIn = (store: Store): Reports => ({
  save: async (report, year, provenance, shown = 'revealed') => {
    const { id: subjectId, username } = report.user_info;

    if (accountIn(subjectId) === undefined) throw new Error('The report names its subject by no account number');
    await store.writeReport(
      { subjectId, username, year, provenance, report, revealed: shown === 'revealed' },
      pagesOf(report),
    );
  },
  pageFor: async (asked) => {
    const found = await store.pageOf(asked.subject, asked.year, asked.page);

    if (found === undefined) return undefined;
    if (found.page?.version === PAGES_VERSION) return servedAs(found, found.page.computed);
    const again = await onceComputedAgain(found, store);

    return again && servedAs(again.where, again.pages.byPage[asked.page]);
  },
  stampOf: (subject, year) => store.stampOf(subject, year),
  yearsFor: (subject) => store.yearsFor(subject),
});

export const theReports = (): Reports => reportsIn(theStore());

export const newestArchetypeOf = async (
  subjectId: string,
  store: Pick<Store, 'addressesOf'>,
  reports: Pick<Reports, 'pageFor'>,
): Promise<ArchetypeKey | null> => {
  const [newest] = await store.addressesOf(subjectId);

  if (newest === undefined) return null;
  const served = await reports.pageFor({ subject: newest.username, year: newest.year, page: '' });

  if (served === undefined || served.provenance.gatheredAt !== newest.gatheredAt) return null;
  return shareCardFigures(served.data as ShareCardSources, served.year, served.provenance.instanceUrl).card.archetype;
};
