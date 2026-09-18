// An Astro component cannot be rendered inside a Vue island, so the navbar's two menus are two components.
export const PROFILE_MENU = {
  trigger:
    'flex items-center gap-2 px-3 py-2 rounded-full text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200',
  triggerAvatar:
    'w-8 h-8 rounded-full ring-2 ring-offset-2 ring-offset-neutral-50 dark:ring-offset-neutral-925 ring-blue-500/50 dark:ring-purple-500/50',
  triggerName: 'text-sm font-medium hidden sm:block max-w-[120px] truncate',
  chevron: 'w-4 h-4 hidden sm:block text-neutral-400',
  panel:
    'absolute right-0 top-full mt-2 w-full sm:w-72 max-w-[90vw] bg-white dark:bg-neutral-950 rounded-xl shadow-lg border border-neutral-200 dark:border-neutral-800 overflow-hidden z-50 transition-all duration-200',
  header:
    'p-4 bg-gradient-to-br from-blue-500/5 to-purple-500/5 dark:from-blue-500/10 dark:to-purple-500/10 border-b border-neutral-200 dark:border-neutral-800',
  headerAvatar: 'w-12 h-12 rounded-full ring-2 ring-white dark:ring-neutral-800',
  headerName: 'text-sm font-semibold text-neutral-900 dark:text-white truncate',
  headerHandle:
    'text-sm text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors',
  item: 'flex items-center gap-3 px-3 py-2 text-sm text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors',
  itemIcon: 'w-4 h-4 text-neutral-400',
  itemHint: 'w-3 h-3 ml-auto text-neutral-400',
} as const;

/** The icons both menus draw, as the `d` of a single stroked path. */
export const PROFILE_ICON = {
  chevron: 'M19 9l-7 7-7-7',
  person: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  outward: 'M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14',
  leaving: 'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1',
} as const;
