import { describe, expect, it } from 'vitest';
import { askedFor } from './asked';

const PAGES = ['', 'overview', 'stats', 'social', 'code', 'impact'];

describe('what the rest of an address asked for', () => {
  it.each([
    ['a year alone, which is the story of it', '2025', { year: '2025', page: '' }],
    ['a year and a page of it', '2025/overview', { year: '2025', page: 'overview' }],
    ['a year with nothing after the separator', '2025/', { year: '2025', page: '' }],
    ['a page with nothing after it', '2025/overview/', { year: '2025', page: 'overview' }],
  ])('is %s', (_case, rest, expected) => {
    expect(askedFor(rest, PAGES)).toEqual(expected);
  });

  // A rest parameter collects whatever follows the subject, and the year is what picks the report:
  // asked for under one nothing is stored of, a page is complete, well-formed and empty.
  it.each([
    ['a link carrying only the person', undefined],
    ['something that is not a year', 'last'],
    ['one two digits short of a year', '25'],
    ['a page of no year', 'overview'],
    ['a page this site does not have', '2025/bio'],
    ['more path than a page of a year', '2025/overview/2024'],
  ])('is no year and no page, given %s', (_case, rest) => {
    expect(askedFor(rest, PAGES)).toEqual({ page: '' });
  });
});
