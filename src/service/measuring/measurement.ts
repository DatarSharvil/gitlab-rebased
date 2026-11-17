import type { AstroGlobal } from 'astro';
import { CONSENT_CDN, type Measurement, TAG_MANAGER } from './tagging';

const CONTAINER = 'REBASED_GTM_CONTAINER_ID';
const CONSENT_DOMAIN = 'REBASED_ONETRUST_DOMAIN_ID';

const A_CONTAINER = /^GTM-[A-Z0-9]+$/;
// OneTrust suffixes a domain's test script with `-test`.
const A_CONSENT_DOMAIN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?:-test)?$/i;

const CONSENT_REPORTS_TO = ['https://geolocation.onetrust.com', CONSENT_CDN];
// The container's Google tag sends to GitLab's server container, and in Tag Manager's preview mode to its run.app host.
const SERVER_CONTAINER = ['https://analytics.gitlab.com', 'https://server-side-tagging-76kjavey4a-uc.a.run.app'];
const TAGS_REPORT_TO = ['https://*.google-analytics.com', 'https://*.analytics.google.com', TAG_MANAGER, ...SERVER_CONTAINER]; // biome-ignore format: one list a line
const TAGS_IMAGES_FROM = ['https://*.google-analytics.com', TAG_MANAGER, ...SERVER_CONTAINER];

export type PagePolicy = Pick<
  NonNullable<AstroGlobal['csp']>,
  'insertDirective' | 'insertScriptResource' | 'insertStyleResource'
>;

const idIn = (env: Record<string, string | undefined>, name: string, shape: RegExp): string | undefined => {
  const value = env[name]?.trim();

  return value && shape.test(value) ? value : undefined;
};

/** Astro writes `'self'` into a `script-src` or `style-src-elem` only while nothing has been inserted into it. */
export const measured = (
  policy: PagePolicy | undefined,
  env: Record<string, string | undefined> = process.env,
): Measurement | undefined => {
  const container = idIn(env, CONTAINER, A_CONTAINER);
  const consentDomain = idIn(env, CONSENT_DOMAIN, A_CONSENT_DOMAIN);

  if (consentDomain === undefined) return undefined;
  const tagged = <T>(origins: readonly T[]): readonly T[] => (container === undefined ? [] : origins);

  for (const origin of ["'self'", ...tagged([TAG_MANAGER]), CONSENT_CDN]) policy?.insertScriptResource(origin);
  policy?.insertDirective(`connect-src 'self' ${[...tagged(TAGS_REPORT_TO), ...CONSENT_REPORTS_TO].join(' ')}`);
  policy?.insertDirective(`img-src 'self' ${[...tagged(TAGS_IMAGES_FROM), CONSENT_CDN].join(' ')}`);
  // OneTrust's banner styles itself with `<style>` elements it writes at runtime.
  for (const resource of ["'self'", "'unsafe-inline'"]) policy?.insertStyleResource({ resource, kind: 'element' });

  return { container, consentDomain };
};
