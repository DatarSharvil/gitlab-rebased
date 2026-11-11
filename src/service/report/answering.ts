import { createHash, randomUUID } from 'node:crypto';
import { REPORT_FILE } from '~/shared/pulling';
import { isYear } from '~/shared/years';
import { pageHref, previewImageAt, SHARE_CARD, SITE_PAGES } from '~/web/components/sitePages';
import type { PagePath } from '~/web/projections/pageData';
import { aPathHere } from '../authorising/authorisation';
import { CACHING, type Pulled, type Reports, type Served, theReports } from '../serving/reports';
import type { Stamp } from '../serving/store';

export interface Asked {
  readonly year?: string;
  readonly page: PagePath;
  readonly card?: true;
  readonly report?: true;
}

export const askedFor = (rest: string | undefined): Asked => {
  const [year, page = '', ...beyond] = (rest ?? '').replace(/\/$/, '').split('/');

  if (beyond.length > 0 || !isYear(year)) return { page: '' };
  if (page === SHARE_CARD) return { year, page: '', card: true };
  if (page === REPORT_FILE) return { year, page: '', report: true };
  if (!Object.hasOwn(SITE_PAGES, page)) return { page: '' };
  return { year, page: page as PagePath };
};

const fileOf = ({ page, card, report }: Asked): string => (card ? SHARE_CARD : report ? REPORT_FILE : page);

const addressOf = (base: string, asked: Asked): string => pageHref(base, fileOf(asked));

const headersFor = (etag?: string): Headers => {
  const headers = new Headers();

  headers.set('vary', 'cookie, host');
  headers.set('cache-control', CACHING);
  if (etag !== undefined) headers.set('etag', etag);
  return headers;
};

/** A strong tag names one set of bytes, and each content coding of a page is another. */
const tagOf = ({ gatheredAt, years }: Omit<Stamp, 'username'>, deploy: string | undefined) => {
  if (deploy === undefined) return undefined;
  const digest = createHash('sha256')
    .update(JSON.stringify([gatheredAt, years, deploy]))
    .digest('base64url');

  return `W/"${digest.slice(0, 27)}"`;
};

const OPAQUE_TAG = /(?:W\/)?("[^"]*")/g;

const carries = (ifNoneMatch: string | null, etag: string | undefined): boolean => {
  if (ifNoneMatch === null || etag === undefined) return false;
  const opaque = etag.replace(/^W\//, '');

  return ifNoneMatch.trim() === '*' || [...ifNoneMatch.matchAll(OPAQUE_TAG)].some(([, held]) => held === opaque);
};

export type Answer =
  | { readonly kind: 'elsewhere'; readonly at: string }
  | { readonly kind: 'unchanged'; readonly headers: Headers }
  | {
      readonly kind: 'nothing';
      readonly subject: string;
      readonly year?: string;
      readonly years: readonly string[];
      readonly headers: Headers;
    }
  | { readonly kind: 'report'; readonly pulled: Pulled; readonly headers: Headers }
  | {
      readonly kind: 'page';
      readonly page: PagePath;
      readonly base: string;
      readonly served: Served;
      readonly years: readonly string[];
      readonly previewImage: string;
      readonly headers: Headers;
    };

export interface Arrived {
  readonly url: URL;
  readonly headers: Headers;
}

// Astro trusts a Host only where it is configured to, so behind a proxy its own url is localhost.
const siteOf = ({ url, headers }: Arrived): string => {
  const host = headers.get('host');

  return host === null || host === url.host ? url.origin : `https://${host}`;
};

/** A page reads its environment as it renders, and a deployment changes that without a build. */
const THIS_DEPLOY: string | undefined = import.meta.env.DEV ? undefined : randomUUID();

export interface Answering {
  readonly reports?: Reports;
  readonly deploy?: string;
}

export const answerFor = async (
  { url, headers }: Arrived,
  subject: string,
  rest: string | undefined,
  { reports = theReports(), deploy = THIS_DEPLOY }: Answering = {},
): Promise<Answer> => {
  const asked = askedFor(rest);
  const { origin, pathname, search } = url;
  const elsewhere = (at: string): Answer => ({ kind: 'elsewhere', at: aPathHere(`${at}${search}`, origin) });
  const ifNoneMatch = headers.get('if-none-match');

  if (ifNoneMatch !== null && deploy !== undefined && asked.year !== undefined) {
    const stamp = await reports.stampOf(subject, asked.year);
    const etag = stamp && tagOf(stamp, deploy);
    const atItsAddress = stamp && addressOf(`/${stamp.username}/${asked.year}`, asked) === pathname;

    if (atItsAddress && carries(ifNoneMatch, etag)) return { kind: 'unchanged', headers: headersFor(etag) };
  }

  const years = await reports.yearsFor(subject);
  const [newest] = years;

  if (rest === undefined && newest !== undefined) {
    return elsewhere(`/${encodeURIComponent(subject)}/${newest}`);
  }

  const served = asked.year === undefined ? undefined : await reports.pageFor({ ...asked, year: asked.year, subject });

  if (served === undefined) {
    const headers = headersFor();

    return { kind: 'nothing', subject, year: asked.year, years, headers };
  }

  const base = `/${served.data.userInfo.username}/${served.year}`;
  const itsAddress = addressOf(base, asked);

  if (itsAddress !== pathname) {
    return elsewhere(itsAddress);
  }

  const etag = tagOf({ gatheredAt: served.provenance.gatheredAt, years }, deploy);

  if (asked.report) {
    const pulled = await reports.reportOf(served.data.userInfo.username, served.year);

    if (pulled === undefined) return { kind: 'nothing', subject, year: asked.year, years, headers: headersFor() };
    return { kind: 'report', pulled, headers: headersFor(etag) };
  }

  return {
    kind: 'page',
    page: asked.page,
    base,
    served,
    years,
    previewImage: previewImageAt(siteOf({ url, headers }), base, served.provenance.gatheredAt),
    headers: headersFor(etag),
  };
};
