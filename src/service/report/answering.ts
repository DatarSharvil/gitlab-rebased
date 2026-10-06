import { isYear } from '~/shared/years';
import { pageHref, SITE_PAGES } from '~/web/components/sitePages';
import { aPathHere } from '../authorising/authorisation';
import { CACHING_FOR_NO_REPORT, reportFor, type Served } from '../serving/reports';
import { type ReportStore, theStore } from '../serving/store';

export interface Asked {
  readonly year?: string;
  readonly page: string;
}

const PAGE_PATHS: readonly string[] = SITE_PAGES.map(({ path }) => path);

export const askedFor = (rest: string | undefined, pages: readonly string[] = PAGE_PATHS): Asked => {
  const [year, page = '', ...beyond] = (rest ?? '').replace(/\/$/, '').split('/');

  if (beyond.length > 0 || !isYear(year) || !pages.includes(page)) return { page: '' };
  return { year, page };
};

const headersFor = (caching: string): Headers => {
  const headers = new Headers();

  headers.set('vary', 'cookie');
  headers.set('cache-control', caching);
  return headers;
};

export type Answer =
  | { readonly kind: 'elsewhere'; readonly at: string }
  | {
      readonly kind: 'nothing';
      readonly subject: string;
      readonly year?: string;
      readonly years: readonly string[];
      readonly headers: Headers;
    }
  | {
      readonly kind: 'page';
      readonly page: string;
      readonly base: string;
      readonly served: Served;
      readonly years: readonly string[];
      readonly headers: Headers;
    };

export interface Answering {
  readonly store?: ReportStore;
  readonly now?: Date;
}

export const answerFor = async (
  url: URL,
  subject: string,
  rest: string | undefined,
  { store = theStore(), now = new Date() }: Answering = {},
): Promise<Answer> => {
  const asked = askedFor(rest);
  const { origin, pathname } = url;
  const elsewhere = (at: string): Answer => ({ kind: 'elsewhere', at: aPathHere(at, origin) });
  const years = await store.yearsFor(subject);
  const [newest] = years;

  if (rest === undefined && newest !== undefined) {
    return elsewhere(`/${encodeURIComponent(subject)}/${newest}`);
  }

  const served = asked.year === undefined ? undefined : await reportFor({ subject, year: asked.year }, store, now);

  if (served === undefined) {
    const headers = headersFor(CACHING_FOR_NO_REPORT);

    return { kind: 'nothing', subject, year: asked.year, years, headers };
  }

  const base = `/${served.report.user_info.username}/${served.year}`;
  const itsAddress = pageHref(base, asked.page);

  if (itsAddress !== pathname) {
    return elsewhere(itsAddress);
  }

  return {
    kind: 'page',
    page: asked.page,
    base,
    served,
    years,
    headers: headersFor(served.caching),
  };
};
