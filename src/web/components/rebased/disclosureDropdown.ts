export interface DisclosureItem {
  readonly text: string;
  readonly href: string;
  readonly current: boolean;
}

export type DisclosurePlacement = 'bottom-start' | 'bottom-end';

export const DISCLOSURE_PANEL = [
  'gl-min-w-15 gl-m-0 gl-p-2 gl-list-none gl-font-regular gl-font-normal gl-tracking-normal gl-text-left',
  'gl-bg-dropdown gl-rounded-xl gl-shadow-lg gl-border-1 gl-border-dropdown',
].join(' ');

export const DISCLOSURE_ITEM = [
  'gl-flex gl-items-center gl-px-4 gl-py-3 gl-rounded-lg gl-whitespace-nowrap gl-no-underline',
  'gl-text-base gl-leading-20 text-(--gl-dropdown-option-text-color-default)',
  'hover:bg-(--gl-dropdown-option-background-color-unselected-hover) focus-visible:gl-focus gl-transition-colors',
].join(' ');

const CURRENT =
  'gl-font-bold bg-(--gl-dropdown-option-background-color-selected-default) hover:bg-(--gl-dropdown-option-background-color-selected-hover)';

export const disclosureItemClasses = (current: boolean): string =>
  current ? `${DISCLOSURE_ITEM} ${CURRENT}` : DISCLOSURE_ITEM;

export const PLACEMENTS: Record<DisclosurePlacement, string> = {
  'bottom-start': 'gl-absolute gl-left-0 gl-top-full gl-mt-3 gl-z-4',
  'bottom-end': 'gl-absolute gl-right-0 gl-top-full gl-mt-3 gl-z-4',
};
