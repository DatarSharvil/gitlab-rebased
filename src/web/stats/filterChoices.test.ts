import { describe, expect, it } from 'vitest';
import { allOr, BY_MONTH_OR_MILESTONE } from './filterChoices';

describe('allOr', () => {
  it('offers everything first, as an empty value, then each option as itself', () => {
    expect(allOr(['17.6', '17.7'])).toEqual([
      { value: '', text: 'All' },
      { value: '17.6', text: '17.6' },
      { value: '17.7', text: '17.7' },
    ]);
  });
});

describe('BY_MONTH_OR_MILESTONE', () => {
  it('groups by month first, then milestone', () => {
    expect(BY_MONTH_OR_MILESTONE.map(({ value }) => value)).toEqual(['month', 'milestone']);
  });
});
