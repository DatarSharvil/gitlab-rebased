import { sourcesOf } from './tree';

/** A Rebased component's own directory, `src/web/components/Rebased<Name>/`. */
const REBASED = /^src\/web\/components\/Rebased[A-Z]\w*\//;

export const markupOutsideRebased = [...sourcesOf('web'), ...sourcesOf('service')].filter(
  ({ name }) => /\.(vue|astro)$/.test(name) && !REBASED.test(name),
);
