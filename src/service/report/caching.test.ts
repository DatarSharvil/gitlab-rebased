import { describe, expect, it } from 'vitest';
import { cachingFor } from './caching';

const IN = (year: number): Date => new Date(`${year}-06-01T00:00:00Z`);

/** A report of a year that is over, which is the one nothing is going to add to. */
const FINISHED = { year: '2024', theirOwn: false };

const directives = (caching: string): string[] => caching.split(',').map((directive) => directive.trim());

describe('what a cache may do with a served report', () => {
  it('keeps a finished year, that year being over rather than merely gathered', () => {
    const kept = directives(cachingFor(FINISHED, IN(2026)));

    expect(kept).toContain('public');
    expect(kept.find((directive) => directive.startsWith('s-maxage'))).toBe('s-maxage=31536000');
  });

  it('leaves a reader revalidating, so the licence to keep one forever stays revocable', () => {
    expect(directives(cachingFor(FINISHED, IN(2026)))).toContain('max-age=0');
  });

  it('keeps the current year only briefly, the next gather being what it is waiting for', () => {
    const kept = directives(cachingFor({ year: '2026', theirOwn: false }, IN(2026)));

    expect(kept).toContain('public');
    expect(kept.find((directive) => directive.startsWith('s-maxage'))).toBe('s-maxage=3600');
  });

  it('keeps a miss no longer than the year that is still going', () => {
    expect(cachingFor(undefined, IN(2026))).toBe(cachingFor({ year: '2026', theirOwn: false }, IN(2026)));
  });

  // A cache that ignores a `Vary` it does not understand is every reader after this one being
  // served the private aggregates in that page's props.
  it('keeps no part of a subject’s own reading, whatever year it is of', () => {
    for (const year of ['2024', '2026']) {
      const kept = directives(cachingFor({ year, theirOwn: true }, IN(2026)));

      expect(kept, year).toContain('private');
      expect(kept, year).toContain('no-store');
      expect(kept, year).not.toContain('public');
    }
  });

  // A year ahead of the clock is nothing the store should be holding, and is certainly not over.
  it('keeps a year that has not happened no longer than the one that is going', () => {
    expect(cachingFor({ year: '2027', theirOwn: false }, IN(2026))).toBe(
      cachingFor({ year: '2026', theirOwn: false }, IN(2026)),
    );
  });
});
