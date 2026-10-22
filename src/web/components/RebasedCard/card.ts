export type CardVariant = 'default' | 'subtle' | 'success' | 'warning' | 'brand';
export type CardPadding = 'default' | 'compact';
export type CardRadius = 'lg' | 'xl';

const VARIANTS = {
  default: 'gl-bg-default gl-border-default',
  subtle: 'gl-bg-subtle gl-border-subtle',
  success: 'gl-bg-feedback-success gl-border-feedback-success',
  warning: 'gl-bg-feedback-warning gl-border-feedback-warning',
  brand: 'gl-bg-feedback-brand gl-border-feedback-brand',
} as const;

const RADII = { lg: 'gl-rounded-lg', xl: 'gl-rounded-xl' } as const;

const PADDINGS = { default: 'gl-p-5', compact: 'gl-p-4' } as const;

export const cardClasses = ({
  variant,
  padding,
  radius = variant === 'default' ? 'xl' : 'lg',
}: {
  variant: CardVariant;
  padding: CardPadding;
  radius?: CardRadius;
}): string => ['gl-border-1', VARIANTS[variant], RADII[radius], PADDINGS[padding]].join(' ');

let filterRows = 0;

// Every island is its own Vue app, and client:only islands get no idPrefix, so useId repeats across them.
export const nextFiltersId = (): string => `rebased-card-filters-${++filterRows}`;
