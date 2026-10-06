import { SITE_PAGES } from '~/web/components/sitePages';
import { holdsAGrant, type Tab } from '../authorising/browser';

export const TAG_MANAGER = 'https://www.googletagmanager.com';
export const CONSENT_CDN = 'https://cdn.cookielaw.org';

export const MEASUREMENT_MARK = 'rebased-measurement';

/** OneTrust's category for performance cookies, which Google Analytics' are filed under. */
const PERFORMANCE = 'C0002';

const PREFERENCES = '[data-cookie-preferences]';

/** What OneTrust writes into a page: its stylesheet in the head, its banner and settings in the body. */
const ONETRUST_ELEMENTS = ['onetrust-style', 'onetrust-consent-sdk'];

/** Astro's router replaces head and body on a navigation, but for elements both pages mark with this. */
const PERSIST = 'data-astro-transition-persist';

const ROUTES = new Set(['gather', 'authorised']);
const PAGES = new Set(SITE_PAGES.map(({ path }) => path).filter(Boolean));

export interface Measurement {
  readonly container: string;
  readonly consentDomain: string;
}

interface TaggedWindow extends Window {
  dataLayer?: unknown[];
  OptanonWrapper?: () => void;
  OnetrustActiveGroups?: string;
  OneTrust?: { ToggleInfoDisplay(): void };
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
    ...(year === undefined ? [] : [':year']),
    ...(page === undefined ? [] : [PAGES.has(page) ? page : ':page']),
  ].join('/');
};

const campaignOf = (url: URL): string => {
  const kept = new URLSearchParams([...url.searchParams].filter(([name]) => name.startsWith('utm_')));

  return kept.size === 0 ? '' : `?${kept}`;
};

const referrerOf = (referrer: string, origin: string): string => {
  if (!URL.canParse(referrer)) return '';
  const from = new URL(referrer);

  return from.origin === origin ? `${origin}${routeOf(from.pathname)}` : `${from.origin}/`;
};

const pageTold = (href: string, referrer: string): PageTold => {
  const url = new URL(href);
  const route = routeOf(url.pathname);

  return {
    page_location: `${url.origin}${route}${campaignOf(url)}`,
    page_title: route,
    page_referrer: referrerOf(referrer, url.origin),
  };
};

const appendScript = (document: Document, attributes: Record<string, string>): void => {
  const element = document.createElement('script');

  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  document.head.append(element);
};

/** OneTrust calls `OptanonWrapper` once it has loaded and again on every change of consent. */
export const tagOnConsent = (
  page: TaggedWindow,
  { container, consentDomain }: Measurement,
  tab: Pick<Tab, 'getItem'>,
): void => {
  if (holdsAGrant(tab)) return;
  let told = pageTold(page.location.href, page.document.referrer);
  let containerLoaded = false;
  let consentAsked = false;
  const consented = () => (page.OnetrustActiveGroups ?? '').split(',').includes(PERFORMANCE);
  const push = (entry: object) => {
    page.dataLayer ??= [];
    page.dataLayer.push(entry);
  };

  const offerPreferences = () => {
    for (const offer of page.document.querySelectorAll<HTMLElement>(PREFERENCES)) offer.hidden = !consentAsked;
  };

  page.OptanonWrapper = () => {
    consentAsked = true;
    offerPreferences();
    if (containerLoaded || !consented() || holdsAGrant(tab)) return;
    containerLoaded = true;
    push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    appendScript(page.document, { src: `${TAG_MANAGER}/gtm.js?id=${encodeURIComponent(container)}` });
    push({ event: 'rebased.page_view', ...told });
  };
  page.document.addEventListener('astro:after-swap', () => {
    told = pageTold(page.location.href, told.page_location);
    offerPreferences();
    if (containerLoaded && consented()) push({ event: 'rebased.page_view', ...told });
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
  page.document.addEventListener('click', ({ target }) => {
    if (target instanceof Element && target.closest(PREFERENCES)) page.OneTrust?.ToggleInfoDisplay();
  });
  appendScript(page.document, {
    src: `${CONSENT_CDN}/scripttemplates/otSDKStub.js`,
    'data-domain-script': consentDomain,
    charset: 'UTF-8',
  });
};

const isTagged = (document: Document): boolean =>
  document.querySelector(`meta[name="${MEASUREMENT_MARK}"]`)?.hasAttribute('data-container') ?? false;

/** Astro's router loads a page in full when a `before-preparation` listener prevents the default. */
export const loadInFullWhereTaggingChanges = (document: Document): void => {
  document.addEventListener('astro:before-preparation', (event) => {
    const load = event.loader;

    event.loader = async () => {
      await load();
      if (isTagged(event.newDocument) !== isTagged(document)) event.preventDefault();
    };
  });
};
