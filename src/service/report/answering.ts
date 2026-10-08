import { createHash, randomUUID } from 'node:crypto';
import { isYear } from '~/shared/years';
import { pageHref, SITE_PAGES } from '~/web/components/sitePages';
import type { PagePath } from '~/web/projections/pageData';
import { aPathHere } from '../authorising/authorisation';
import { CACHING, pageFor, type Served } from '../serving/reports';
import { type ReportStore, type Stamp, theStore } from '../serving/store';

export interface Asked {
  readonly year?: string;
  readonly page: PagePath;
}

const PAGE_PATHS: readonly string[] = SITE_PAGES.map(({ path }) => path);

export const askedFor = (rest: string | undefined, pages: readonly string[] = PAGE_PATHS): Asked => {
  const [year, page = '', ...beyond] = (rest ?? '').replace(/\/$/, '').split('/');

  if (beyond.length > 0 || !isYear(year) || !pages.includes(page)) return { page: '' };
  return { year, page: page as PagePath };
};

const headersFor = (etag?: string): Headers => {
  const headers = new Headers();

  headers.set('vary', 'cookie');
  headers.set('cache-control', CACHING);
  if (etag !== undefined) headers.set('etag', etag);
  return headers;
};

/** A strong tag names one set of bytes, and each content coding of a page is another. */
const tagOf = ({ gatheredAt, graphAt, years }: Omit<Stamp, 'username'>, deploy: string | undefined) => {
  if (deploy === undefined) return undefined;
  const digest = createHash('sha256')
    .update(JSON.stringify([gatheredAt, graphAt ?? null, years, deploy]))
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
  | {
      readonly kind: 'page';
      readonly page: PagePath;
      readonly base: string;
      readonly served: Served;
      readonly years: readonly string[];
      readonly headers: Headers;
    };

export interface Arrived {
  readonly url: URL;
  readonly headers: Headers;
}

/** A page reads its environment as it renders, and a deployment changes that without a build. */
const THIS_DEPLOY: string | undefined = import.meta.env.DEV ? undefined : randomUUID();

export interface Answering {
  readonly store?: ReportStore;
  readonly deploy?: string;
}

export const answerFor = async (
  { url, headers }: Arrived,
  subject: string,
  rest: string | undefined,
  { store = theStore(), deploy = THIS_DEPLOY }: Answering = {},
): Promise<Answer> => {
  const asked = askedFor(rest);
  const { origin, pathname } = url;
  const elsewhere = (at: string): Answer => ({ kind: 'elsewhere', at: aPathHere(at, origin) });
  const ifNoneMatch = headers.get('if-none-match');

  if (ifNoneMatch !== null && deploy !== undefined && asked.year !== undefined) {
    const stamp = await store.stampOf(subject, asked.year);
    const etag = stamp && tagOf(stamp, deploy);
    const atItsAddress = stamp && pageHref(`/${stamp.username}/${asked.year}`, asked.page) === pathname;

    if (atItsAddress && carries(ifNoneMatch, etag)) return { kind: 'unchanged', headers: headersFor(etag) };
  }

  const years = await store.yearsFor(subject);
  const [newest] = years;

  if (rest === undefined && newest !== undefined) {
    return elsewhere(`/${encodeURIComponent(subject)}/${newest}`);
  }

  const served = asked.year === undefined ? undefined : await pageFor({ ...asked, year: asked.year, subject }, store);

  if (served === undefined) {
    const headers = headersFor();

    return { kind: 'nothing', subject, year: asked.year, years, headers };
  }

  const base = `/${served.data.userInfo.username}/${served.year}`;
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
    headers: headersFor(tagOf({ gatheredAt: served.provenance.gatheredAt, graphAt: served.graphAt, years }, deploy)),
  };
};
