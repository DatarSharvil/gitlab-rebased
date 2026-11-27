export type CardVariant = 'default' | 'success' | 'warning' | 'brand' | 'unboxed';
export type CardPadding = 'default' | 'compact';

const VARIANTS = {
  default: 'bg-tile border-tile-edge',
  success: 'bg-tile-raised border-tile-edge border-l-2 border-l-(--kit-success)',
  warning: 'bg-tile-raised border-tile-edge border-l-2 border-l-(--kit-acc)',
  brand: 'bg-tile-raised border-tile-edge border-l-2 border-l-(--kit-tier)',
} as const;

const PADDINGS = { default: 'gl-p-5', compact: 'gl-p-4' } as const;

export const cardClasses = ({ variant, padding }: { variant: CardVariant; padding: CardPadding }): string =>
  variant === 'unboxed'
    ? 'border-t border-tile-edge gl-pt-5'
    : ['border', VARIANTS[variant], PADDINGS[padding]].join(' ');

export const cardHeading = (variant: CardVariant) =>
  variant === 'unboxed'
    ? { title: 'game-title gl-m-0 gl-text-strong', description: 'game-lede gl-mt-2 gl-mb-0 gl-text-subtle' }
    : { title: 'tile-label gl-m-0 gl-text-strong', description: 'gl-mt-2 gl-mb-0 gl-text-sm gl-text-subtle' };

let filterRows = 0;

// Every island is its own Vue app, and client:only islands get no idPrefix, so useId repeats across them.
export const nextFiltersId = (): string => `rebased-card-filters-${++filterRows}`;
