export interface DisclosureItem {
  readonly text: string;
  readonly href: string;
  readonly current: boolean;
}

export type DisclosurePlacement = 'bottom-start' | 'bottom-end';

export const DISCLOSURE_PANEL = [
  'gl-min-w-15 gl-m-0 gl-py-2 gl-px-0 gl-list-none gl-text-left',
  'bg-(--kit-panel) gl-border-1 border-(--kit-line) rounded-none',
].join(' ');

const DISCLOSURE_ITEM = [
  'gl-flex gl-items-center gl-gap-3 gl-px-4 gl-py-3 gl-whitespace-nowrap gl-no-underline',
  'gl-font-monospace gl-font-[500] text-[12px] leading-none tracking-[0.08em]',
  "before:content-['▶'_/_''] before:text-[10px] before:text-(--kit-acc)",
  'hover:bg-(--kit-wash) hover:text-(--kit-fg)',
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--kit-acc) gl-transition-colors',
].join(' ');

export const disclosureItemClasses = (current: boolean): string =>
  `${DISCLOSURE_ITEM} ${current ? 'text-(--kit-fg)' : 'text-(--kit-fg2) before:invisible'}`;
