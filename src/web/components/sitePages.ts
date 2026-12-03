import type { PagePath } from '../projections/pageData';
import type { IconName } from './rebased/icon';

interface SitePage {
  readonly label: string;
}

export const SITE_PAGES: Readonly<Record<PagePath, SitePage>> = {
  '': { label: 'Rebased' },
  dashboard: { label: 'Dashboard' },
  data: { label: 'Data' },
};

interface NavigatedPage {
  readonly path: PagePath;
  readonly label: string;
  readonly icon: IconName;
}

export const NAVIGATED_PAGES: readonly NavigatedPage[] = [
  { path: '', label: 'Rebased story', icon: 'home' },
  { path: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
];

export const pageHref = (base: string, path: string): string => (path === '' ? base || '/' : `${base}/${path}`);

export const SHARE_CARD = 'rebased.png';

export const CARD_SVG = 'card.svg';

export type CardFile = typeof SHARE_CARD | typeof CARD_SVG;

// LinkedIn keeps a preview image for days, by its address.
export const previewImageAt = (site: string, base: string, gatheredAt: string): string =>
  `${site.replace(/\/$/, '')}${pageHref(base, SHARE_CARD)}?v=${Date.parse(gatheredAt).toString(36)}`;
