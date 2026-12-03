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

export const YEAR_EMBEDS = ['strip.svg', 'mini.svg', 'card.svg', 'badge.svg'] as const;

export const CARDS_EMBED = 'cards.svg';

export type YearEmbed = (typeof YEAR_EMBEDS)[number];

export type Embed = YearEmbed | typeof CARDS_EMBED;

export const isYearEmbed = (file: string | undefined): file is YearEmbed =>
  (YEAR_EMBEDS as readonly (string | undefined)[]).includes(file);

export const isEmbed = (file: string | undefined): file is Embed => file === CARDS_EMBED || isYearEmbed(file);

// LinkedIn keeps a preview image for days, by its address.
export const previewImageAt = (site: string, base: string, gatheredAt: string): string =>
  `${site.replace(/\/$/, '')}${pageHref(base, SHARE_CARD)}?v=${Date.parse(gatheredAt).toString(36)}`;
