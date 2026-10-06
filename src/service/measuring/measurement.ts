import type { AstroGlobal } from 'astro';
import { CONSENT_CDN, type Measurement, TAG_MANAGER } from './tagging';

const CONTAINER = 'REBASED_GTM_CONTAINER_ID';
const CONSENT_DOMAIN = 'REBASED_ONETRUST_DOMAIN_ID';

const A_CONTAINER = /^GTM-[A-Z0-9]+$/;
// OneTrust suffixes a domain's test script with `-test`.
const A_CONSENT_DOMAIN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?:-test)?$/i;

const REPORTS_TO = [
  'https://*.google-analytics.com',
  'https://*.analytics.google.com',
  TAG_MANAGER,
  'https://geolocation.onetrust.com',
  CONSENT_CDN,
];
const IMAGES_FROM = ['https://*.google-analytics.com', TAG_MANAGER, CONSENT_CDN];

/** What a page renders where the deployment measures: the tags, or a mark that it holds them back. */
export type Measured = Measurement | 'held back';

export type PagePolicy = Pick<
  NonNullable<AstroGlobal['csp']>,
  'insertDirective' | 'insertScriptResource' | 'insertStyleResource'
>;

interface Page {
  readonly carriesPrivateWork?: boolean;
}

const idIn = (env: Record<string, string | undefined>, name: string, shape: RegExp): string | undefined => {
  const value = env[name]?.trim();

  return value && shape.test(value) ? value : undefined;
};

/** Astro writes `'self'` into a `script-src` or `style-src-elem` only while nothing has been inserted into it. */
export const measured = (
  policy: PagePolicy | undefined,
  { carriesPrivateWork = false }: Page = {},
  env: Record<string, string | undefined> = process.env,
): Measured | undefined => {
  const container = idIn(env, CONTAINER, A_CONTAINER);
  const consentDomain = idIn(env, CONSENT_DOMAIN, A_CONSENT_DOMAIN);

  if (container === undefined || consentDomain === undefined) return undefined;
  if (carriesPrivateWork) return 'held back';

  for (const origin of ["'self'", TAG_MANAGER, CONSENT_CDN]) policy?.insertScriptResource(origin);
  policy?.insertDirective(`connect-src 'self' ${REPORTS_TO.join(' ')}`);
  policy?.insertDirective(`img-src 'self' ${IMAGES_FROM.join(' ')}`);
  // OneTrust's banner styles itself with `<style>` elements it writes at runtime.
  for (const resource of ["'self'", "'unsafe-inline'"]) policy?.insertStyleResource({ resource, kind: 'element' });

  return { container, consentDomain };
};
