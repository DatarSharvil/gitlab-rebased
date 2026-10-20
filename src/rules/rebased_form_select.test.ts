import { describe, expect, it } from 'vitest';
import { markupOutsideRebased as markup } from './rebased_markup';

describe('the Rebased form select', () => {
  it('is the only select: no native <select> outside the Rebased components', () => {
    expect(markup.filter(({ source }) => /<select\b/.test(source)).map(({ name }) => name)).toEqual([]);
  });
});
