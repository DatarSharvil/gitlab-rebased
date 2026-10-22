import { describe, expect, it } from 'vitest';
import { badgeClasses } from './badge';

describe('badgeClasses', () => {
  it('draws GitLab’s badge: a 12px pill padded 2px by 6px', () => {
    expect(badgeClasses('neutral').split(' ')).toEqual(
      expect.arrayContaining(['gl-rounded-full', 'gl-px-2-5', 'gl-py-1', 'gl-text-sm', 'gl-leading-16']),
    );
  });

  it('takes its colours from the variant’s badge tokens', () => {
    expect(badgeClasses('success')).toContain(
      'bg-(--gl-badge-success-background-color-default) text-(--gl-badge-success-text-color-default)',
    );
    expect(badgeClasses('tier')).toContain('bg-(--gl-badge-tier-background-color-default)');
  });

  it('keeps its shape in forced colours with a border', () => {
    expect(badgeClasses('neutral')).toContain('forced-colors:gl-border-1');
  });
});
