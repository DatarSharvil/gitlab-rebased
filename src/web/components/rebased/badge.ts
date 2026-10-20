export type BadgeVariant = 'neutral' | 'info' | 'success' | 'danger' | 'tier';

const BASE =
  'gl-inline-flex gl-items-center gl-justify-center gl-gap-2 gl-px-2-5 gl-py-1 gl-rounded-full gl-text-sm gl-leading-16 gl-font-normal gl-whitespace-nowrap forced-colors:gl-border-1 gl-transition gl-duration-medium gl-ease';

const VARIANTS = {
  neutral: 'bg-(--gl-badge-neutral-background-color-default) text-(--gl-badge-neutral-text-color-default)',
  info: 'bg-(--gl-badge-info-background-color-default) text-(--gl-badge-info-text-color-default)',
  success: 'bg-(--gl-badge-success-background-color-default) text-(--gl-badge-success-text-color-default)',
  danger: 'bg-(--gl-badge-danger-background-color-default) text-(--gl-badge-danger-text-color-default)',
  tier: 'bg-(--gl-badge-tier-background-color-default) text-(--gl-badge-tier-text-color-default)',
} as const;

type LinkedVariant = Extract<BadgeVariant, 'neutral' | 'tier'>;

const LINKED: Record<LinkedVariant, string> = {
  neutral:
    'hover:bg-(--gl-badge-neutral-background-color-hover) hover:text-(--gl-badge-neutral-text-color-hover) hover:inset-ring hover:inset-ring-(--gl-badge-neutral-border-color-hover)',
  tier: 'hover:bg-(--gl-badge-tier-background-color-hover) hover:text-(--gl-badge-tier-text-color-hover) hover:inset-ring hover:inset-ring-(--gl-badge-tier-border-color-hover)',
};

const isLinkedVariant = (variant: BadgeVariant): variant is LinkedVariant => variant in LINKED;

export const badgeClasses = ({ variant, linked }: { variant: BadgeVariant; linked: boolean }): string =>
  [BASE, VARIANTS[variant], linked && isLinkedVariant(variant) && LINKED[variant], linked && 'focus-visible:gl-focus']
    .filter(Boolean)
    .join(' ');
