import { describe, expect, it } from 'vitest';
import { type ButtonCategory, type ButtonSize, type ButtonVariant, buttonClasses } from './button';

const EVERY = (['default', 'confirm', 'danger'] as ButtonVariant[]).flatMap((variant) =>
  (['primary', 'tertiary'] as ButtonCategory[]).flatMap((category) =>
    (['medium', 'small'] as ButtonSize[]).flatMap((size) =>
      [true, false].flatMap((selected) =>
        [true, false].map((iconOnly) => ({ variant, category, size, selected, iconOnly })),
      ),
    ),
  ),
);

const UNSELECTED = { variant: 'default', size: 'medium', selected: false, iconOnly: false } as const;

describe('buttonClasses', () => {
  it.each(EVERY)(
    'draws $variant $category $size, selected $selected, icon only $iconOnly, from the kit, square',
    (look) => {
      const classes = buttonClasses(look);
      expect(classes).not.toMatch(/--gl-button-/);
      expect(classes).not.toMatch(/\brounded-(?!none\b)/);
      expect(classes).toContain('gl-font-monospace');
    },
  );

  it('marks the selected button with the kit’s accent, which an unselected one does not carry', () => {
    expect(buttonClasses({ ...UNSELECTED, category: 'primary', selected: true })).toContain('border-(--kit-acc)');
    expect(buttonClasses({ ...UNSELECTED, category: 'primary' })).not.toContain('border-(--kit-acc)');
  });

  it('underlines a tertiary button of text, as the run’s links are, and not one holding only an icon', () => {
    expect(buttonClasses({ ...UNSELECTED, category: 'tertiary' })).toMatch(/(?:^| )underline(?: |$)/);
    expect(buttonClasses({ ...UNSELECTED, category: 'tertiary', iconOnly: true })).not.toMatch(
      /(?:^| )underline(?: |$)/,
    );
  });
});
