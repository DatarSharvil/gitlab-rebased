import { describe, expect, it } from 'vitest';
import { badgeClasses } from './badge';

describe('badgeClasses', () => {
  it('draws GitLab’s badge: a 12px pill padded 2px by 6px', () => {
    expect(badgeClasses({ variant: 'neutral', linked: false }).split(' ')).toEqual(
      expect.arrayContaining(['gl-rounded-full', 'gl-px-2-5', 'gl-py-1', 'gl-text-sm', 'gl-leading-16']),
    );
  });

  it('takes its colours from the variant’s badge tokens', () => {
    expect(badgeClasses({ variant: 'success', linked: false })).toContain(
      'bg-(--gl-badge-success-background-color-default) text-(--gl-badge-success-text-color-default)',
    );
    expect(badgeClasses({ variant: 'tier', linked: false })).toContain('bg-(--gl-badge-tier-background-color-default)');
  });

  it('keeps its shape in forced colours with a border', () => {
    expect(badgeClasses({ variant: 'neutral', linked: false })).toContain('forced-colors:gl-border-1');
  });

  it('answers a hover and shows its focus only when it is a link', () => {
    expect(badgeClasses({ variant: 'neutral', linked: false })).not.toContain('hover:');
    expect(badgeClasses({ variant: 'neutral', linked: true })).toContain(
      'hover:bg-(--gl-badge-neutral-background-color-hover)',
    );
    expect(badgeClasses({ variant: 'neutral', linked: true })).toContain('focus-visible:gl-focus');
  });
});
