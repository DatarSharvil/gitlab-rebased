import { describe, expect, it } from 'vitest';
import { codePersonality, type PersonalityFigures } from './codePersonality';

const figures = (overrides: Partial<PersonalityFigures> = {}): PersonalityFigures => ({
  totalAuthoredMRs: 1,
  totalReviewedMRs: 0,
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  ...overrides,
});

const titleOf = (overrides: Partial<PersonalityFigures>) => codePersonality(figures(overrides)).title;

describe('codePersonality', () => {
  it('calls a reader who reviews more than twice what they write the Guardian', () => {
    expect(titleOf({ totalAuthoredMRs: 10, totalReviewedMRs: 21 })).toBe('The Guardian');
  });

  it('calls one who reviews more than they write, but not twice over, the Mentor', () => {
    expect(titleOf({ totalAuthoredMRs: 10, totalReviewedMRs: 11 })).toBe('The Mentor');
  });

  it('calls one who authored nothing the Guardian from their first review, not a division by zero', () => {
    expect(titleOf({ totalAuthoredMRs: 0, totalReviewedMRs: 5 })).toBe('The Guardian');
  });

  it('reads a year of neither as balanced, rather than a division by no merge requests', () => {
    expect(titleOf({ totalAuthoredMRs: 0, totalReviewedMRs: 0 })).toBe('The Artisan');
  });

  it('calls one who writes a hundred merge requests without out-reviewing them the Machine', () => {
    expect(titleOf({ totalAuthoredMRs: 101, totalReviewedMRs: 50 })).toBe('The Machine');
  });

  it('calls one who adds more than twice what they delete the Builder', () => {
    expect(titleOf({ totalLinesAdded: 201, totalLinesDeleted: 100 })).toBe('The Builder');
  });

  it('calls one who deletes more than they add the Refactorer', () => {
    expect(titleOf({ totalLinesAdded: 100, totalLinesDeleted: 101 })).toBe('The Refactorer');
  });

  it('calls a balanced reader the Artisan', () => {
    expect(titleOf({ totalLinesAdded: 100, totalLinesDeleted: 100 })).toBe('The Artisan');
  });

  it('gives every classification an emoji and a description to render', () => {
    const classified = codePersonality(figures({ totalAuthoredMRs: 10, totalReviewedMRs: 21 }));

    expect(classified.emoji).not.toBe('');
    expect(classified.desc).not.toBe('');
  });

  it('classifies on the figures alone, so the same figures always read the same way', () => {
    const counted = figures({ totalAuthoredMRs: 10, totalReviewedMRs: 21 });

    expect(codePersonality(counted)).toEqual(codePersonality(counted));
  });
});
