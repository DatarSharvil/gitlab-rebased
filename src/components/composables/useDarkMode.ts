import { sharedFlag } from './sharedFlag';

/**
 * Whether the page is in dark mode, for the components that colour a canvas themselves rather than
 * hand the job to a Tailwind `dark:` class.
 *
 * `Layout.astro` sets the class before first paint and `DarkModeToggle.astro` flips it. Both write
 * `dark` on `document.documentElement`, and this is the only thing that reads it.
 */
export const useDarkMode = sharedFlag(
  () => document.documentElement.classList.contains('dark'),
  (changed) => {
    const observer = new MutationObserver(changed);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  },
);
