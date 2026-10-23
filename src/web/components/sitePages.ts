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

// LinkedIn keeps a preview image for days, by its address.
export const previewImageAt = (site: string, base: string, gatheredAt: string): string =>
  `${site.replace(/\/$/, '')}${pageHref(base, SHARE_CARD)}?v=${Date.parse(gatheredAt).toString(36)}`;

// `build.format: 'file'` emits a fork's story as `index.html`, which GitLab Pages serves for its directory too.
const siteRootAt = (story: string): string => {
  const at = new URL(story);

  at.pathname = `${at.pathname.replace(/[^/]*\.html$/, '').replace(/\/*$/, '')}/`;
  return at.href;
};

// GitLab Pages publishes a project under a path the build is not told, so a fork has no base to spell.
export const pageUrl = (base: string, path: string, story: string): string =>
  base === '' ? new URL(path, siteRootAt(story)).href : pageHref(base, path);
