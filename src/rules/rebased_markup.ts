import { sourcesOf } from './tree';

const REBASED = 'src/web/components/rebased/';

export const markupOutsideRebased = [...sourcesOf('web'), ...sourcesOf('service')].filter(
  ({ name }) => /\.(vue|astro)$/.test(name) && !name.startsWith(REBASED),
);
