import { MEASURED, type Measured, MOMENTS } from '~/web/components/measure';
import { SITE_PAGES } from '~/web/components/sitePages';
import { holdsAGrant, type Tab } from '../authorising/browser';

export const TAG_MANAGER = 'https://www.googletagmanager.com';
export const CONSENT_CDN = 'https://cdn.cookielaw.org';

export const MEASUREMENT_MARK = 'rebased-measurement';

/** What OneTrust writes into a page: its stylesheet in the head, its banner and settings in the body. */
const ONETRUST_ELEMENTS = ['onetrust-style', 'onetrust-consent-sdk'];

/** Astro's router replaces head and body on a navigation, but for elements both pages mark with this. */
const PERSIST = 'data-astro-transition-persist';

const ROUTES = new Set(['gather', 'authorised']);
const PAGES = new Set(Object.keys(SITE_PAGES).filter(Boolean));

const A_YEAR = /^\d{4}$/;

/** Google Ads reads its click ids, and Google's cross-domain linker `_gl`, off the page's address. */
const AD_PARAMETERS = new Set(['gclid', 'gbraid', 'wbraid', '_gl']);

const ALLOWED: Readonly<Record<string, Readonly<Record<string, readonly unknown[]>>>> = MOMENTS;

/** Tag Manager carries a key over from one push to every later push that leaves it out. */
const UNSET = Object.fromEntries(
  Object.values(ALLOWED)
    .flatMap(Object.keys)
    .map((key) => [key, undefined]),
);

const INTERNAL = 'rebased.internal';

export interface Measurement {
  readonly container?: string;
  readonly consentDomain: string;
}

interface TaggedWindow extends Window {
  dataLayer?: unknown[];
  gtag?: (...command: unknown[]) => void;
}

interface PageTold {
  readonly page_location: string;
  readonly page_title: string;
  readonly page_referrer: string;
}

const routeOf = (pathname: string): string => {
  const [first, year, page] = pathname.split('/').filter(Boolean);

  if (first === undefined) return '/';
  if (year === undefined && ROUTES.has(first)) return `/${first}`;
  return [
    '',
    ':subject',
    ...(year === undefined ? [] : [A_YEAR.test(year) ? year : ':year']),
    ...(page === undefined ? [] : [PAGES.has(page) ? page : ':page']),
  ].join('/');
};

const campaignOf = (url: URL): string => {
  const kept = new URLSearchParams(
    [...url.searchParams].filter(([name]) => name.startsWith('utm_') || AD_PARAMETERS.has(name)),
  );

  return kept.size === 0 ? '' : `?${kept}`;
};

const referrerOf = (referrer: string, origin: string): string => {
  if (!URL.canParse(referrer)) return '';
  const from = new URL(referrer);

  return from.origin === origin ? `${origin}${routeOf(from.pathname)}` : `${from.origin}/`;
};

export const pageTold = (href: string, referrer: string): PageTold => {
  const url = new URL(href);
  const route = routeOf(url.pathname);

  return {
    page_location: `${url.origin}${route}${campaignOf(url)}`,
    page_title: route,
    page_referrer: referrerOf(referrer, url.origin),
  };
};

const momentOf = ({ name, params }: Measured): Record<string, unknown> | undefined => {
  if (!Object.hasOwn(ALLOWED, name)) return undefined;
  const allowed = Object.entries(ALLOWED[name]);

  if (!allowed.every(([key, values]) => values.includes(params[key]))) return undefined;
  return Object.fromEntries(allowed.map(([key]) => [key, params[key]]));
};

const appendScript = (document: Document, attributes: Record<string, string>): void => {
  const element = document.createElement('script');

  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  document.head.append(element);
};

/** Google's tags enforce consent themselves, from the page's defaults and OneTrust's updates to them. */
export const tagThePage = (
  page: TaggedWindow,
  { container, consentDomain }: Measurement,
  tab: Pick<Tab, 'getItem' | 'setItem'>,
): void => {
  if (holdsAGrant(tab)) return;
  if (new URL(page.location.href).searchParams.get('traffic_type') === 'internal') tab.setItem(INTERNAL, '');
  const trafficType = tab.getItem(INTERNAL) === null ? undefined : 'internal';
  let told = pageTold(page.location.href, page.document.referrer);
  const push = (name: string, params: object) => {
    page.dataLayer ??= [];
    page.dataLayer.push({ event: `rebased.${name}`, ...UNSET, ...params, traffic_type: trafficType });
  };
  // A Google tag sends the page's own address and title with every event, unless told otherwise.
  const tell = () => {
    page.gtag?.('set', told);
    push('page_view', told);
  };

  page.document.addEventListener('astro:after-swap', () => {
    told = pageTold(page.location.href, told.page_location);
    if (container !== undefined) tell();
  });
  page.document.addEventListener('astro:before-swap', ({ newDocument }) => {
    for (const id of ONETRUST_ELEMENTS) {
      const kept = page.document.getElementById(id);

      if (kept === null) continue;
      const standIn = newDocument.createElement(kept.localName);

      kept.setAttribute(PERSIST, id);
      standIn.setAttribute(PERSIST, id);
      (kept.parentElement === page.document.head ? newDocument.head : newDocument.body).append(standIn);
    }
  });
  appendScript(page.document, {
    src: `${CONSENT_CDN}/scripttemplates/otSDKStub.js`,
    type: 'text/javascript',
    charset: 'UTF-8',
    'data-domain-script': consentDomain,
  });
  if (container === undefined) return;
  tell();
  page.document.addEventListener(MEASURED, (event) => {
    const { detail } = event as CustomEvent<Measured>;
    const moment = momentOf(detail);

    if (moment !== undefined) push(detail.name, moment);
  });
  appendScript(page.document, { async: '', src: `${TAG_MANAGER}/gtm.js?id=${encodeURIComponent(container)}` });
};
