import { describe, expect, it } from 'vitest';
import { cardClasses } from './card';

const look = (overrides: Partial<Parameters<typeof cardClasses>[0]> = {}) =>
  cardClasses({ surface: 'default', padding: 'default', ...overrides });

describe('cardClasses', () => {
  it('draws a section card on the default surface with its border, xl corners and 16px padding', () => {
    expect(look().split(' ')).toEqual(
      expect.arrayContaining(['gl-bg-default', 'gl-border-default', 'gl-rounded-xl', 'gl-p-5']),
    );
  });

  it('pairs each surface’s background with its own border', () => {
    expect(look({ surface: 'subtle' })).toContain('gl-bg-subtle gl-border-subtle');
    expect(look({ surface: 'warning' })).toContain('gl-bg-feedback-warning gl-border-feedback-warning');
  });

  it('rounds nested and feedback cards lg unless they ask for xl', () => {
    expect(look({ surface: 'subtle' })).toContain('gl-rounded-lg');
    expect(look({ surface: 'subtle', radius: 'xl' })).toContain('gl-rounded-xl');
    expect(look({ surface: 'warning', radius: 'xl' })).not.toContain('gl-rounded-lg');
  });

  it('never moves or shadows on hover, since a card is not a control', () => {
    expect(look()).not.toContain('hover:');
  });

  it('pads a compact card 12px', () => {
    expect(look({ padding: 'compact' })).toContain('gl-p-4');
  });
});
