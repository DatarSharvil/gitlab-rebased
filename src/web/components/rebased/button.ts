/** Confirm and danger come only as primary, the one way the app uses them. */
export type ButtonVariant = 'default' | 'confirm' | 'danger';
export type ButtonCategory = 'primary' | 'tertiary';
export type ButtonSize = 'small' | 'medium';

const BASE = [
  'gl-inline-flex gl-items-center gl-justify-center gl-gap-2 gl-shrink-0 rounded-none',
  'gl-font-monospace gl-font-[500] leading-none gl-whitespace-nowrap gl-cursor-pointer',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--kit-acc)',
  'gl-transition-colors gl-duration-medium gl-ease',
].join(' ');

const DISABLED = 'disabled:bg-transparent disabled:text-(--kit-fg3) disabled:gl-cursor-not-allowed';

const SIZES = {
  medium: {
    text: 'gl-border-1 gl-min-h-7 gl-px-4 text-[12px] tracking-[0.08em]',
    icon: 'gl-border-1 gl-h-7 gl-w-7 gl-overflow-hidden',
  },
  small: {
    text: 'gl-border-1 gl-min-h-6 gl-px-3 text-[11px] tracking-[0.08em]',
    icon: 'gl-border-1 gl-h-6 gl-w-6 gl-overflow-hidden',
  },
} as const;

const LINK = {
  medium: 'text-[12px] tracking-[0.04em] underline underline-offset-3 pointer-coarse:min-h-[44px]',
  small: 'text-[11px] tracking-[0.04em] underline underline-offset-3 pointer-coarse:min-h-[44px]',
} as const;

const LOOKS = {
  primary:
    'border-(--kit-line) bg-(--kit-ground) text-(--kit-fg2) hover:border-(--kit-line-strong) hover:text-(--kit-fg) aria-expanded:border-(--kit-line-strong) aria-expanded:text-(--kit-fg) disabled:border-(--kit-line)',
  tertiary: 'border-transparent bg-transparent text-(--kit-fg2) hover:bg-(--kit-wash) hover:text-(--kit-fg)',
  link: 'bg-transparent text-(--kit-fg2) hover:text-(--kit-fg)',
  confirm:
    'border-(--kit-acc) bg-(--kit-acc) text-(--kit-on-acc) hover:border-(--kit-acc-hover) hover:bg-(--kit-acc-hover) disabled:border-(--kit-line)',
  danger:
    'border-(--kit-danger) bg-(--kit-danger) text-(--kit-on-acc) hover:border-(--kit-danger-hover) hover:bg-(--kit-danger-hover) disabled:border-(--kit-line)',
  selected: 'border-(--kit-acc) bg-(--kit-ground) text-(--kit-fg) hover:text-(--kit-fg)',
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
}): string => {
  const quiet = variant === 'default' && category === 'tertiary';
  const link = quiet && !iconOnly && !selected;
  const look = selected ? 'selected' : variant !== 'default' ? variant : link ? 'link' : category;

  return [BASE, iconOnly ? SIZES[size].icon : link ? LINK[size] : SIZES[size].text, LOOKS[look], DISABLED].join(' ');
};
