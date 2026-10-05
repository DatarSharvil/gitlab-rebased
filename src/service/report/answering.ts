import { isYear } from '~/shared/years';
import { pageHref, SITE_PAGES } from '~/web/components/sitePages';
import { type Application, aPathHere } from '../authorising/authorisation';
import { applicationOffered } from '../authorising/registration';
import { CACHING_FOR_NO_REPORT, type Served } from '../serving/reports';
import { type Sides, theSides } from '../serving/sides';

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
      readonly application: Application | undefined;
      readonly headers: Headers;
    };

export interface Answering {
  readonly sides?: Sides;
  readonly offering?: () => Application | undefined;
  readonly now?: Date;
}

export const answerFor = async (
  request: Request,
  subject: string,
  rest: string | undefined,
  { sides = theSides(), offering = applicationOffered, now = new Date() }: Answering = {},
): Promise<Answer> => {
  const asked = askedFor(rest);
  const { origin, pathname } = new URL(request.url);
  const elsewhere = (at: string): Answer => ({ kind: 'elsewhere', at: aPathHere(at, origin) });
  const years = await sides.reading.yearsOf(subject);
  const [newest] = years;

  if (rest === undefined && newest !== undefined) {
    return elsewhere(`/${encodeURIComponent(subject)}/${newest}`);
  }

  const application = offering();
  const served =
    asked.year === undefined ? undefined : await sides.reading.reportAt({ subject, year: asked.year }, request, now);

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
    application,
    headers: headersFor(served.caching),
  };
};
