import type { PagePath } from '../projections/pageData';
import type { IconName } from './rebased/icon';

interface SitePage {
  readonly label: string;
  readonly icon: IconName;
  readonly inNav?: false;
}

export const SITE_PAGES: Readonly<Record<PagePath, SitePage>> = {
  '': { label: 'Rebased', icon: 'tanuki' },
  overview: { label: 'Overview', icon: 'home' },
  stats: { label: 'Stats', icon: 'chart' },
  social: { label: 'Social', icon: 'users' },
  code: { label: 'Code', icon: 'code' },
  data: { label: 'Data', icon: 'information-o', inNav: false },
};

export const NAVIGATED_PAGES = Object.entries(SITE_PAGES).flatMap(([path, page]) =>
  page.inNav === false ? [] : [{ path, ...page }],
);

export const pageHref = (base: string, path: string): string => (path === '' ? base || '/' : `${base}/${path}`);

// `build.format: 'file'` emits a fork's story as `index.html`, which GitLab Pages serves for its directory too.
const siteRootAt = (story: string): string => {
  const at = new URL(story);

  at.pathname = `${at.pathname.replace(/[^/]*\.html$/, '').replace(/\/*$/, '')}/`;
  return at.href;
};

// GitLab Pages publishes a project under a path the build is not told, so a fork has no base to spell.
export const pageUrl = (base: string, path: string, story: string): string =>
  base === '' ? new URL(path, siteRootAt(story)).href : pageHref(base, path);
