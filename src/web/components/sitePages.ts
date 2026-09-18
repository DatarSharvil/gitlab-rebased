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

/**
 * Where a page of a site is. A fork publishes one site, at the root; a service publishes one per
 * subject and year, so every link on a page it serves carries whose page a reader is on.
 */
export const pageHref = (base: string, path: string): string => (path === '' ? base || '/' : `${base}/${path}`);
