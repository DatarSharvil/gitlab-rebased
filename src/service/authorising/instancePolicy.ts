import type { AstroGlobal } from 'astro';

const sources = (...urls: (string | undefined)[]): string =>
  ["'self'", ...new Set(urls.flatMap((url) => (url ? [new URL(url).origin] : [])))].join(' ');

/** `astro.config.service.ts` is read at build, and the instance is named in the environment at start. */
export const allowTheInstance = (
  policy: AstroGlobal['csp'],
  instanceUrl: string | undefined,
  imagesAlsoFrom?: string,
): void => {
  policy?.insertDirective(`connect-src ${sources(instanceUrl)}`);
  policy?.insertDirective(`img-src ${sources(instanceUrl, imagesAlsoFrom)}`);
};
