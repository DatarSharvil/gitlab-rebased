import { createHash, randomUUID } from 'node:crypto';
import { REPORT_FILE } from '~/shared/pulling';
import { isYear } from '~/shared/years';
import { pageHref, previewImageAt, SHARE_CARD, SITE_PAGES } from '~/web/components/sitePages';
import type { PagePath } from '~/web/projections/pageData';
import { aPathHere } from '../authorising/authorisation';
import { CACHING, type HeldReport, type Reports, type Served, theReports } from '../serving/reports';
import type { Stamp } from '../serving/store';

export interface Asked {
  readonly year?: string;
  readonly page: PagePath;
  readonly file?: typeof SHARE_CARD | typeof REPORT_FILE;
}

export const askedFor = (rest: string | undefined): Asked => {
  const [year, page = '', ...beyond] = (rest ?? '').replace(/\/$/, '').split('/');

  if (beyond.length > 0 || !isYear(year)) return { page: '' };
  if (page === SHARE_CARD || page === REPORT_FILE) return { year, page: '', file: page };
  if (!Object.hasOwn(SITE_PAGES, page)) return { page: '' };
  return { year, page: page as PagePath };
};

const addressOf = (base: string, { page, file }: Asked): string => pageHref(base, file ?? page);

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
  | { readonly kind: 'report'; readonly held: HeldReport; readonly headers: Headers }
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

  const nothing: Answer = { kind: 'nothing', subject, year: asked.year, years, headers: headersFor() };
  const { year } = asked;

  if (year === undefined) return nothing;

  if (asked.file === REPORT_FILE) {
    const held = await reports.reportOf(subject, year);

    if (held === undefined) return nothing;
    const itsAddress = addressOf(`/${held.report.user_info.username}/${year}`, asked);

    if (itsAddress !== pathname) return elsewhere(itsAddress);
    return { kind: 'report', held, headers: headersFor(tagOf({ gatheredAt: held.gatheredAt, years }, deploy)) };
  }

  const served = await reports.pageFor({ ...asked, year, subject });

  if (served === undefined) return nothing;

  const base = `/${served.data.userInfo.username}/${served.year}`;
  const itsAddress = addressOf(base, asked);

  if (itsAddress !== pathname) {
    return elsewhere(itsAddress);
  }

  return {
    kind: 'page',
    page: asked.page,
    base,
    served,
    years,
    previewImage: previewImageAt(siteOf({ url, headers }), base, served.provenance.gatheredAt),
    headers: headersFor(tagOf({ gatheredAt: served.provenance.gatheredAt, years }, deploy)),
  };
};
