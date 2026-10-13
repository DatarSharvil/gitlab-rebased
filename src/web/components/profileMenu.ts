// An Astro component cannot be rendered inside a Vue island, so the navbar's two menus are two components.
export const PROFILE_MENU = {
  trigger:
    'gl-flex gl-items-center gl-gap-3 gl-px-4 gl-py-3 gl-rounded-full gl-text-default hover:bg-(--gl-action-neutral-background-color-hover) focus-visible:gl-focus gl-transition-all gl-duration-medium',
  triggerAvatar:
    'gl-w-7 gl-h-7 gl-rounded-full ring-2 ring-offset-2 ring-offset-(--gl-application-chrome-background-color) ring-(--gl-avatar-border-color-default)',
  triggerName: 'gl-text-base gl-leading-20 gl-font-semibold gl-hidden sm:gl-block gl-max-w-15 gl-truncate',
  chevron: 'gl-w-5 gl-h-5 gl-hidden sm:gl-block gl-text-subtle',
  panel:
    'gl-absolute gl-right-0 gl-top-full gl-mt-3 gl-w-full sm:gl-w-37 gl-max-w-screen gl-bg-dropdown gl-rounded-xl gl-shadow-lg gl-border-1 gl-border-dropdown gl-overflow-hidden gl-z-4 gl-transition-all gl-duration-medium',
  header: 'gl-p-5 gl-border-b-1 gl-border-dropdown',
  headerAvatar: 'gl-w-9 gl-h-9 gl-rounded-full ring-2 ring-(--gl-background-color-default)',
  headerName: 'gl-text-base gl-leading-20 gl-font-bold gl-text-strong gl-truncate',
  headerHandle: 'gl-text-base gl-leading-20 gl-text-link gl-transition-colors',
  item: 'gl-flex gl-items-center gl-gap-4 gl-px-4 gl-py-3 gl-text-base gl-leading-20 gl-text-default hover:bg-(--gl-action-neutral-background-color-hover) gl-rounded-lg gl-transition-colors',
  itemIcon: 'gl-w-5 gl-h-5 gl-text-subtle',
  itemHint: 'gl-w-4 gl-h-4 gl-ml-auto gl-text-subtle',
} as const;

export const PROFILE_ICON = {
  chevron: 'M19 9l-7 7-7-7',
  person: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  outward: 'M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14',
  leaving: 'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1',
} as const;
