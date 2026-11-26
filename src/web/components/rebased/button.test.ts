import { describe, expect, it } from 'vitest';
import { buttonClasses } from './button';

describe('buttonClasses', () => {
  it('takes the selected tokens over its variant’s when selected', () => {
    const selected = buttonClasses({
      variant: 'default',
      category: 'primary',
      size: 'medium',
      selected: true,
      iconOnly: false,
    });
    expect(selected).toContain('bg-(--gl-button-selected-background-color-default)');
    expect(selected).not.toContain('bg-(--gl-button-default-primary-background-color-default)');
  });
});
