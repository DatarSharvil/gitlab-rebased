/** One page of a report's site, as the navbar offers it and as an address spells it. */
export interface SitePage {
  /** What the address carries after the site's own, which for the story is nothing. */
  readonly path: string;
  readonly label: string;
  readonly icon: string;
}

/** Every page there is of a report, in the order a reader is offered them. */
export const SITE_PAGES: readonly SitePage[] = [
  { path: '', label: 'Rebased', icon: 'sparkles' },
  { path: 'overview', label: 'Overview', icon: 'home' },
  { path: 'stats', label: 'Stats', icon: 'chart' },
  { path: 'social', label: 'Social', icon: 'users' },
  { path: 'code', label: 'Code', icon: 'code' },
  { path: 'impact', label: 'Impact', icon: 'lightbulb' },
];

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
