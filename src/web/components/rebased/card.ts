export type CardVariant = 'default' | 'subtle' | 'success' | 'warning' | 'brand';
export type CardPadding = 'default' | 'compact';

const VARIANTS = {
  default: 'bg-tile border-tile-edge',
  subtle: 'bg-tile-raised border-tile-edge',
  success: 'bg-tile-raised border-tile-edge border-l-2 border-l-(--kit-success)',
  warning: 'bg-tile-raised border-tile-edge border-l-2 border-l-(--kit-acc)',
  brand: 'bg-tile-raised border-tile-edge border-l-2 border-l-(--kit-tier)',
} as const;

const PADDINGS = { default: 'gl-p-5', compact: 'gl-p-4' } as const;

export const cardClasses = ({ variant, padding }: { variant: CardVariant; padding: CardPadding }): string =>
  ['border', VARIANTS[variant], PADDINGS[padding]].join(' ');

let filterRows = 0;

// Every island is its own Vue app, and client:only islands get no idPrefix, so useId repeats across them.
export const nextFiltersId = (): string => `rebased-card-filters-${++filterRows}`;
