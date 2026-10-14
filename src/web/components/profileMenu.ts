// An Astro component cannot be rendered inside a Vue island, so the navbar's two menus are two components.
export const PROFILE_MENU = {
  triggerAvatar:
    'gl-w-6 gl-h-6 gl-rounded-full ring-2 ring-offset-2 ring-offset-(--gl-application-chrome-background-color) ring-(--gl-avatar-border-color-default)',
  triggerName: 'gl-text-base gl-leading-20 gl-font-semibold gl-hidden sm:gl-block gl-max-w-15 gl-truncate',
  chevron: 'gl-hidden sm:gl-block gl-text-subtle',
  panel:
    'gl-absolute gl-right-0 gl-top-full gl-mt-3 gl-w-full sm:gl-w-37 gl-max-w-screen gl-bg-dropdown gl-rounded-xl gl-shadow-lg gl-border-1 gl-border-dropdown gl-overflow-hidden gl-z-4 gl-transition-all gl-duration-medium',
  header: 'gl-p-5 gl-border-b-1 gl-border-dropdown',
  headerAvatar: 'gl-w-9 gl-h-9 gl-rounded-full ring-2 ring-(--gl-background-color-default)',
  headerName: 'gl-text-base gl-leading-20 gl-font-bold gl-text-strong gl-truncate',
  headerHandle: 'gl-text-base gl-leading-20 gl-text-link gl-transition-colors',
  item: 'gl-flex gl-items-center gl-gap-4 gl-px-4 gl-py-3 gl-text-base gl-leading-20 gl-text-default hover:bg-(--gl-action-neutral-background-color-hover) gl-rounded-lg gl-transition-colors',
  itemIcon: 'gl-text-subtle',
  itemHint: 'gl-ml-auto gl-text-subtle',
} as const;
