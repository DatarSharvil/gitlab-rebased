import { describe, expect, it } from 'vitest';
import { buttonClasses } from './button';

const look = (overrides: Partial<Parameters<typeof buttonClasses>[0]> = {}) =>
  buttonClasses({
    variant: 'default',
    category: 'primary',
    size: 'medium',
    selected: false,
    iconOnly: false,
    ...overrides,
  });

describe('buttonClasses', () => {
  it('draws a default primary button from its GitLab tokens, 32px tall', () => {
    expect(look()).toContain('bg-(--gl-button-default-primary-background-color-default)');
    expect(look()).toContain('border-(--gl-button-default-primary-border-color-default)');
    expect(look()).toContain('gl-min-h-7');
  });

  it('fills a confirm primary button with the confirm tokens', () => {
    expect(look({ variant: 'confirm' })).toContain('bg-(--gl-button-confirm-primary-background-color-default)');
  });

  it('fills a danger button with the danger tokens, whatever its category', () => {
    expect(look({ variant: 'danger' })).toContain('bg-(--gl-button-danger-primary-background-color-default)');
    expect(look({ variant: 'danger', category: 'tertiary' })).not.toContain('--gl-button-default-');
  });

  it('leaves a tertiary button without a fill or border until hovered', () => {
    expect(look({ category: 'tertiary' })).toContain('bg-(--gl-button-default-tertiary-background-color-default)');
    expect(look({ category: 'tertiary' })).toContain('hover:bg-(--gl-button-default-tertiary-background-color-hover)');
  });

  it('takes the selected tokens over its variant’s when selected', () => {
    const selected = look({ selected: true });
    expect(selected).toContain('bg-(--gl-button-selected-background-color-default)');
    expect(selected).not.toContain('bg-(--gl-button-default-primary-background-color-default)');
  });

  it('shows GitLab’s focus ring and disabled state', () => {
    expect(look()).toContain('focus-visible:gl-focus');
    expect(look()).toContain('disabled:bg-(--gl-button-disabled-background-color)');
    expect(look()).toContain('disabled:gl-cursor-not-allowed');
  });

  it('is square with no side padding when it holds only an icon', () => {
    expect(look({ iconOnly: true })).toContain('gl-w-7');
    expect(look({ iconOnly: true })).not.toContain('gl-px-4');
  });

  it('is 24px tall at small', () => {
    expect(look({ size: 'small' })).toContain('gl-min-h-6');
  });

  it('is a 44px circle at circle, whatever it holds', () => {
    for (const iconOnly of [true, false]) {
      expect(look({ size: 'circle', iconOnly })).toContain('gl-w-[44px]');
      expect(look({ size: 'circle', iconOnly })).toContain('gl-h-[44px]');
      expect(look({ size: 'circle', iconOnly })).toContain('gl-rounded-full');
      expect(look({ size: 'circle', iconOnly })).not.toContain('gl-rounded-lg');
    }
  });
});
