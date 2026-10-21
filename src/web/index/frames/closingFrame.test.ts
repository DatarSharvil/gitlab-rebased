import { describe, expect, it } from 'vitest';
import { closingFrameCopy, linkedInShareUrl } from './closingFrame';

describe('the closing frame copy', () => {
  it('toasts the year after the one the story tells', () => {
    expect(closingFrameCopy('2026', 'rebased-demo').thanks).toBe(
      "Thanks for being an amazing contributor. Here's to an even more impactful 2027!",
    );
  });

  it('signs off with the year and the subject, as the outro slide did', () => {
    expect(closingFrameCopy('2026', 'rebased-demo').signOff).toBe('GitLab Rebased 2026 • @rebased-demo');
  });
});

describe('the LinkedIn share link', () => {
  it('shares the page the reader is on, titled with the year', () => {
    expect(linkedInShareUrl('https://example.gitlab.io/rebased/?a=1&b=2', '2026')).toBe(
      'https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fexample.gitlab.io%2Frebased%2F%3Fa%3D1%26b%3D2&title=My%20GitLab%20Rebased%202026',
    );
  });
});
