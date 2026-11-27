import type { AstroGlobal } from 'astro';

export const allowImagesDrawnHere = (policy: AstroGlobal['csp']): void => {
  policy?.insertDirective("img-src 'self' blob:");
};
