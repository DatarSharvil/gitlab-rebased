import { isYear } from '~/shared/years';
import { pageHref, SITE_PAGES, type SitePath } from '~/web/components/sitePages';
import type { Application } from '../authorising/authorisation';
import { applicationOffered } from '../authorising/registration';
import { CACHING_FOR_NO_REPORT, reportFor, type Served, yearsFor } from '../serving/reports';
import type { ReportStore, Sessions } from '../serving/store';
import { whoIsLooking } from '../serving/viewing';

/** Which report a path asks for, and which page of it. */
export interface Asked {
  /** Absent where what follows the subject is not a year, or is not a page of one. */
  readonly year?: string;
  /** The page's own path, which is empty for the story and for an address about neither. */
  readonly page: SitePath;
}

const PAGE_PATHS: readonly SitePath[] = SITE_PAGES.map(({ path }) => path);

export const askedFor = (rest: string | undefined, pages: readonly SitePath[] = PAGE_PATHS): Asked => {
  const [year, asked = '', ...beyond] = (rest ?? '').replace(/\/$/, '').split('/');
  const page = pages.find((each) => each === asked);

  if (beyond.length > 0 || !isYear(year) || page === undefined) return { page: '' };
  return { year, page };
};

/** A reading may be somebody's own, so a cache is told what the answer came with before what it may keep. */
const headersFor = (caching: string): Headers => {
  const headers = new Headers();

  headers.set('vary', 'cookie');
  headers.set('cache-control', caching);
  return headers;
};

/** What the service answers at a subject's address. A redirect carries no headers: nothing of it is a reading. */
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
      /** Which page of the report, as `SITE_PAGES` spells it. */
      readonly page: SitePath;
      /** The address this report's pages hang off: the account's own spelling, and the year held. */
      readonly base: string;
      readonly served: Served;
      readonly years: readonly string[];
      readonly application: Application | undefined;
      readonly headers: Headers;
    };

export interface Answering {
  readonly store?: ReportStore;
  readonly sessions?: Sessions;
  readonly send?: typeof fetch;
  readonly offering?: () => Application | undefined;
  readonly now?: Date;
}

export const answerFor = async (
  request: Request,
  subject: string,
  rest: string | undefined,
  { store, sessions, send, offering = applicationOffered, now = new Date() }: Answering = {},
): Promise<Answer> => {
  const asked = askedFor(rest);
  const years = await yearsFor(subject, store);
  const [newest] = years;

  /** Where a link carrying only the person goes: the newest year held of them, rather than a page of none. */
  if (rest === undefined && newest !== undefined) {
    return { kind: 'elsewhere', at: `/${encodeURIComponent(subject)}/${newest}` };
  }

  const application = offering();
  const looking =
    asked.year === undefined
      ? undefined
      : await whoIsLooking(application, request.headers, send, now.getTime(), undefined, sessions);
  const served =
    asked.year === undefined ? undefined : await reportFor({ subject, year: asked.year }, looking, store, now);

  if (served === undefined) {
    const headers = headersFor(CACHING_FOR_NO_REPORT);

    return { kind: 'nothing', subject, year: asked.year, years, headers };
  }

  const base = `/${served.report.user_info.username}/${served.year}`;
  const itsAddress = pageHref(base, asked.page);

  if (itsAddress !== new URL(request.url).pathname) {
    return { kind: 'elsewhere', at: itsAddress };
  }

  return {
    kind: 'page',
    page: asked.page,
    base,
    served,
    years,
    application,
    headers: headersFor(served.caching),
  };
};
