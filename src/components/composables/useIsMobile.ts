import { sharedFlag } from './sharedFlag';

/**
 * Tailwind's `sm`. Components branch on it to pick a layout, a label density or an axis
 * orientation, and those choices sit next to CSS that breaks at the same width.
 */
const MOBILE_BREAKPOINT = 640;

/** Whether the viewport is narrower than the mobile breakpoint. */
export const useIsMobile = sharedFlag(
  () => window.innerWidth < MOBILE_BREAKPOINT,
  (changed) => {
    window.addEventListener('resize', changed);
    return () => window.removeEventListener('resize', changed);
  },
);
