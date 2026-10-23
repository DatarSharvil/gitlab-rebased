import { describe, expect, it } from 'vitest';
import { type ArchetypeFigures, archetype, readArchetype } from './archetype';

const figures = (overrides: Partial<ArchetypeFigures> = {}): ArchetypeFigures => ({
  totalAuthoredMRs: 1,
  totalReviewedMRs: 0,
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  ...overrides,
});

const titleOf = (overrides: Partial<ArchetypeFigures>) => archetype(figures(overrides)).title;

describe('archetype', () => {
  it('calls a reader who reviews more than twice what they write the Guardian', () => {
    expect(titleOf({ totalAuthoredMRs: 10, totalReviewedMRs: 21 })).toBe('The Guardian');
  });

  it('calls one who reviews more than they write, but not twice over, the Mentor', () => {
    expect(titleOf({ totalAuthoredMRs: 10, totalReviewedMRs: 11 })).toBe('The Mentor');
  });

  it('calls one who authored nothing the Guardian from their first review, not a division by zero', () => {
    expect(titleOf({ totalAuthoredMRs: 0, totalReviewedMRs: 5 })).toBe('The Guardian');
  });

  it('calls one who writes a hundred merge requests without out-reviewing them the Engine', () => {
    expect(titleOf({ totalAuthoredMRs: 101, totalReviewedMRs: 50 })).toBe('The Engine');
  });

  it('calls one who adds more than twice what they delete the Pioneer', () => {
    expect(titleOf({ totalLinesAdded: 201, totalLinesDeleted: 100 })).toBe('The Pioneer');
  });

  it('calls one who deletes more than they add the Refactorer', () => {
    expect(titleOf({ totalLinesAdded: 100, totalLinesDeleted: 101 })).toBe('The Refactorer');
  });

  it('calls a balanced reader the Artisan', () => {
    expect(titleOf({ totalLinesAdded: 100, totalLinesDeleted: 100 })).toBe('The Artisan');
  });

  it('reads no archetype at all when the run could not read diff statistics', () => {
    expect(readArchetype({ ...figures({ totalReviewedMRs: 5 }), capabilities: { diffStats: false } })).toBeNull();
    expect(readArchetype({ ...figures({ totalReviewedMRs: 5 }), capabilities: { diffStats: true } })?.key).toBe(
      'guardian',
    );
  });
});
