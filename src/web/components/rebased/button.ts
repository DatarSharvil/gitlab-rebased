/** Confirm and danger come only as primary, the one way the app uses them. */
export type ButtonVariant = 'default' | 'confirm' | 'danger';
export type ButtonCategory = 'primary' | 'tertiary';
export type ButtonSize = 'small' | 'medium' | 'circle';

const BASE =
  'gl-inline-flex gl-items-center gl-justify-center gl-gap-2 gl-shrink-0 gl-border-1 gl-text-base gl-leading-16 gl-whitespace-nowrap gl-cursor-pointer focus-visible:gl-focus gl-transition-colors gl-duration-medium gl-ease';

const DISABLED =
  'disabled:bg-(--gl-button-disabled-background-color) disabled:border-(--gl-button-disabled-border-color) disabled:text-(--gl-button-disabled-foreground-color) disabled:gl-cursor-not-allowed';

const SIZES = {
  medium: { text: 'gl-rounded-lg gl-min-h-7 gl-min-w-7 gl-px-4', icon: 'gl-rounded-lg gl-h-7 gl-w-7' },
  small: { text: 'gl-rounded-lg gl-min-h-6 gl-min-w-6 gl-px-3', icon: 'gl-rounded-lg gl-h-6 gl-w-6' },
  circle: {
    text: 'gl-rounded-full gl-h-[44px] gl-w-[44px] gl-overflow-hidden',
    icon: 'gl-rounded-full gl-h-[44px] gl-w-[44px] gl-overflow-hidden',
  },
} as const;

const LOOKS = {
  'default-primary':
    'bg-(--gl-button-default-primary-background-color-default) border-(--gl-button-default-primary-border-color-default) text-(--gl-button-default-primary-foreground-color-default) hover:bg-(--gl-button-default-primary-background-color-hover) hover:border-(--gl-button-default-primary-border-color-hover) hover:text-(--gl-button-default-primary-foreground-color-hover) active:bg-(--gl-button-default-primary-background-color-active) active:border-(--gl-button-default-primary-border-color-active) active:text-(--gl-button-default-primary-foreground-color-active)',
  'default-tertiary':
    'bg-(--gl-button-default-tertiary-background-color-default) border-(--gl-button-default-tertiary-border-color-default) text-(--gl-button-default-tertiary-foreground-color-default) hover:bg-(--gl-button-default-tertiary-background-color-hover) hover:border-(--gl-button-default-tertiary-border-color-hover) hover:text-(--gl-button-default-tertiary-foreground-color-hover) active:bg-(--gl-button-default-tertiary-background-color-active) active:border-(--gl-button-default-tertiary-border-color-active) active:text-(--gl-button-default-tertiary-foreground-color-active)',
  'confirm-primary':
    'bg-(--gl-button-confirm-primary-background-color-default) border-(--gl-button-confirm-primary-border-color-default) text-(--gl-button-confirm-primary-foreground-color-default) hover:bg-(--gl-button-confirm-primary-background-color-hover) hover:border-(--gl-button-confirm-primary-border-color-hover) hover:text-(--gl-button-confirm-primary-foreground-color-hover) active:bg-(--gl-button-confirm-primary-background-color-active) active:border-(--gl-button-confirm-primary-border-color-active) active:text-(--gl-button-confirm-primary-foreground-color-active)',
  'danger-primary':
    'bg-(--gl-button-danger-primary-background-color-default) border-(--gl-button-danger-primary-border-color-default) text-(--gl-button-danger-primary-foreground-color-default) hover:bg-(--gl-button-danger-primary-background-color-hover) hover:border-(--gl-button-danger-primary-border-color-hover) hover:text-(--gl-button-danger-primary-foreground-color-hover) active:bg-(--gl-button-danger-primary-background-color-active) active:border-(--gl-button-danger-primary-border-color-active) active:text-(--gl-button-danger-primary-foreground-color-active)',
  selected:
    'bg-(--gl-button-selected-background-color-default) border-(--gl-button-selected-border-color-default) text-(--gl-button-selected-foreground-color-default) hover:bg-(--gl-button-selected-background-color-hover) hover:border-(--gl-button-selected-border-color-hover) hover:text-(--gl-button-selected-foreground-color-hover) active:bg-(--gl-button-selected-background-color-active) active:border-(--gl-button-selected-border-color-active) active:text-(--gl-button-selected-foreground-color-active)',
} as const;

export const buttonClasses = ({
  variant,
  category,
  size,
  selected,
  iconOnly,
}: {
  variant: ButtonVariant;
  category: ButtonCategory;
  size: ButtonSize;
  selected: boolean;
  iconOnly: boolean;
}): string =>
  [
    BASE,
    iconOnly ? SIZES[size].icon : SIZES[size].text,
    LOOKS[
      selected ? 'selected' : variant === 'default' ? (`default-${category}` as const) : (`${variant}-primary` as const)
    ],
    DISABLED,
  ].join(' ');
