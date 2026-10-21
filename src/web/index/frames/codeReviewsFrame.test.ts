import { describe, expect, it } from 'vitest';
import { codeReviewsBlocks, codeReviewsFrameCopy } from './codeReviewsFrame';

describe('the code-reviews frame copy', () => {
  it('names the reviewed merge requests under the figure, and counts the comments left', () => {
    expect(codeReviewsFrameCopy({ totalReviewedMRs: 103, totalComments: 241 })).toMatchObject({
      noun: 'merge requests',
      comments: '241 comments left',
    });
  });

  it('thanks the reader for helping teammates only when they reviewed something', () => {
    expect(codeReviewsFrameCopy({ totalReviewedMRs: 103, totalComments: 0 }).cheer).toBe(
      'Helping teammates ship better code!\u00a0💪',
    );
    expect(codeReviewsFrameCopy({ totalReviewedMRs: 0, totalComments: 0 }).cheer).toBe('');
  });

  it('lights the blocks for the reviews, labelled by them', () => {
    expect(codeReviewsBlocks({ totalReviewedMRs: 103 })).toEqual({
      value: 103,
      label: 'A grid lit in proportion to 103 merge requests reviewed',
    });
  });
});
