import { describe, expect, it } from 'vitest';
import { yearItems, yearMenuOf } from './yearMenu';

const HELD = [
  { year: '2026', at: '/alice/2026/dashboard' },
  { year: '2025', at: '/alice/2025/dashboard' },
];

describe('the year menu', () => {
  it('offers every year held, in the order held, marking the one being read', () => {
    expect(yearMenuOf(HELD, '2025', { gatherAnother: false })).toEqual([
      { text: '2026', href: '/alice/2026/dashboard', current: false },
      { text: '2025', href: '/alice/2025/dashboard', current: true },
    ]);
  });

  it.each([
    ['one year', HELD.slice(0, 1)],
    ['none', []],
  ])('is no menu with %s held', (_case, years) => {
    expect(yearMenuOf(years, '2026', { gatherAnother: false })).toBeUndefined();
  });

  it('ends on gathering another year, for the reader whose years they are', () => {
    expect(yearMenuOf(HELD, '2025', { gatherAnother: true })).toEqual([
      { text: '2026', href: '/alice/2026/dashboard', current: false },
      { text: '2025', href: '/alice/2025/dashboard', current: true },
      { text: 'Gather another year…', href: '/', current: false },
    ]);
  });

  it('is a menu for the reader whose year it is, with one year held', () => {
    expect(yearMenuOf(HELD.slice(0, 1), '2026', { gatherAnother: true })).toEqual([
      { text: '2026', href: '/alice/2026/dashboard', current: true },
      { text: 'Gather another year…', href: '/', current: false },
    ]);
  });
});

describe('the years held, listed', () => {
  it('marks none where the page reads no year held', () => {
    expect(yearItems(HELD.slice(0, 1))).toEqual([{ text: '2026', href: '/alice/2026/dashboard', current: false }]);
  });
});
