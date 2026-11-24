import type { AstroGlobal } from 'astro';

/** `astro.config.service.ts` is read at build, and the instance is named in the environment at start. */
const sources = (...urls: (string | undefined)[]): string =>
  ["'self'", ...new Set(urls.flatMap((url) => (url ? [new URL(url).origin] : [])))].join(' ');

export const allowTheTokenExchange = (policy: AstroGlobal['csp'], instanceUrl: string | undefined): void => {
  policy?.insertDirective(`connect-src ${sources(instanceUrl)}`);
};

export const allowAvatarsFrom = (policy: AstroGlobal['csp'], ...instanceUrls: (string | undefined)[]): void => {
  policy?.insertDirective(`img-src ${sources(...instanceUrls)}`);
};
