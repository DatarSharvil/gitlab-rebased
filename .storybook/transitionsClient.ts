/** Stands in for `astro:transitions/client`, which only Astro's own Vite plugin resolves. */
export const navigate = (href: string): void => location.assign(href);
