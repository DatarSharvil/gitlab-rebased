import { describe, expect, it } from 'vitest';
import { spanSeconds } from './recordSpan';

describe('the span a record was open for', () => {
  it('measures from the opening to the end', () => {
    expect(spanSeconds('2026-03-01T00:00:00Z', '2026-03-02T12:00:00Z')).toBe(36 * 3600);
  });

  // The two edge cases three call sites answered three ways; pinned here so a change restates the decision.
  it('has none for a record still in flight, which is not a span of nothing', () => {
    expect(spanSeconds('2026-03-01T00:00:00Z', null)).toBeNull();
    expect(spanSeconds('2026-03-01T00:00:00Z', undefined)).toBeNull();
    expect(spanSeconds('2026-03-01T00:00:00Z')).toBeNull();
  });

  it('has none for a record GitLab records as ending before it began', () => {
    expect(spanSeconds('2026-03-02T00:00:00Z', '2026-03-01T00:00:00Z')).toBeNull();
  });

  it('is zero for a record that ended in the instant it opened, which is a span', () => {
    expect(spanSeconds('2026-03-01T00:00:00Z', '2026-03-01T00:00:00Z')).toBe(0);
  });

  // Records are read back off disk, so an unparseable timestamp is data rather than a reason to throw.
  it('has none for a timestamp it cannot read', () => {
    expect(spanSeconds('not a date', '2026-03-01T00:00:00Z')).toBeNull();
    expect(spanSeconds('2026-03-01T00:00:00Z', 'not a date')).toBeNull();
  });

  it('rounds to the second, so the two sides of the published boundary agree exactly', () => {
    expect(spanSeconds('2026-03-01T00:00:00.000Z', '2026-03-01T00:00:00.400Z')).toBe(0);
    expect(spanSeconds('2026-03-01T00:00:00.000Z', '2026-03-01T00:00:00.600Z')).toBe(1);
  });
});
