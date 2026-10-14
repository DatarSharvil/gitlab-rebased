import { describe, expect, it } from 'vitest';
import { sourcesOf } from './tree';

const REBASED = 'src/web/components/rebased/';
const markup = sourcesOf('web').filter(({ name }) => /\.(vue|astro)$/.test(name) && !name.startsWith(REBASED));

describe('the Rebased toggle', () => {
  it('is the only toggle switch, none being built by hand', () => {
    expect(
      markup
        .filter(({ source }) => source.includes('role="switch"') || source.includes('--gl-toggle-switch-'))
        .map(({ name }) => name),
    ).toEqual([]);
  });
});
