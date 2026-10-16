import { describe, expect, it } from 'vitest';
import { markupOutsideRebased as markup } from './rebased_markup';

describe('the Rebased toggle', () => {
  it('is the only toggle switch, none being built by hand', () => {
    expect(
      markup
        .filter(({ source }) => source.includes('role="switch"') || source.includes('--gl-toggle-switch-'))
        .map(({ name }) => name),
    ).toEqual([]);
  });
});
