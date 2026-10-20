import type { IconName } from './rebased/icon';

interface SitePage {
  readonly path: string;
  readonly label: string;
  readonly icon: IconName;
  readonly inNav?: false;
}

export const SITE_PAGES: readonly SitePage[] = [
  { path: '', label: 'Rebased', icon: 'tanuki' },
  { path: 'overview', label: 'Overview', icon: 'home' },
  { path: 'stats', label: 'Stats', icon: 'chart' },
  { path: 'social', label: 'Social', icon: 'users' },
  { path: 'code', label: 'Code', icon: 'code' },
  { path: 'data', label: 'Data', icon: 'information-o', inNav: false },
];

export const NAVIGATED_PAGES: readonly SitePage[] = SITE_PAGES.filter((page) => page.inNav !== false);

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
