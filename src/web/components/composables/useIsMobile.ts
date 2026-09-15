import { sharedFlag } from './sharedFlag';

// Tailwind's `sm`; the CSS these components sit beside breaks at the same width.
const MOBILE_BREAKPOINT = 640;

export const useIsMobile = sharedFlag(
  () => window.innerWidth < MOBILE_BREAKPOINT,
  (changed) => {
    window.addEventListener('resize', changed);
    return () => window.removeEventListener('resize', changed);
  },
);
