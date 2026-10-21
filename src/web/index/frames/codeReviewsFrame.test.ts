import { describe, expect, it } from 'vitest';
import { codeReviewsFrameCopy } from './codeReviewsFrame';

describe('the code-reviews frame copy', () => {
  it('names one reviewed merge request in the singular and any other count in the plural', () => {
    expect(codeReviewsFrameCopy({ totalReviewedMRs: 1, totalComments: 1 }).noun).toBe('merge request');
    expect(codeReviewsFrameCopy({ totalReviewedMRs: 0, totalComments: 0 }).noun).toBe('merge requests');
    expect(codeReviewsFrameCopy({ totalReviewedMRs: 103, totalComments: 241 }).noun).toBe('merge requests');
  });

  it('counts the comments left in the singular at one, grouped as the figure is', () => {
    expect(codeReviewsFrameCopy({ totalReviewedMRs: 1, totalComments: 1 }).comments).toBe('1 comment left');
    expect(codeReviewsFrameCopy({ totalReviewedMRs: 103, totalComments: 241 }).comments).toBe('241 comments left');
    expect(codeReviewsFrameCopy({ totalReviewedMRs: 1_000_000, totalComments: 1_000_000 }).comments).toBe(
      '1,000,000 comments left',
    );
  });

  it('thanks the reader for helping teammates only when they reviewed something', () => {
    expect(codeReviewsFrameCopy({ totalReviewedMRs: 103, totalComments: 0 }).cheer).toBe(
      'Helping teammates ship better code!\u00a0💪',
    );
    expect(codeReviewsFrameCopy({ totalReviewedMRs: 0, totalComments: 0 }).cheer).toBe('');
  });

  it('labels the visualisation with the number of reviews, since it illustrates that figure', () => {
    expect(codeReviewsFrameCopy({ totalReviewedMRs: 1, totalComments: 1 }).visualisationLabel).toBe(
      'A grid lit in proportion to 1 merge request reviewed',
    );
    expect(codeReviewsFrameCopy({ totalReviewedMRs: 1_000_000, totalComments: 0 }).visualisationLabel).toBe(
      'A grid lit in proportion to 1,000,000 merge requests reviewed',
    );
  });
});
