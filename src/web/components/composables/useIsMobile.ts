import { sharedFlag } from './sharedFlag';

const MOBILE_BREAKPOINT = 640;

export const useIsMobile = sharedFlag(
  () => window.innerWidth < MOBILE_BREAKPOINT,
  (changed) => {
    window.addEventListener('resize', changed);
    return () => window.removeEventListener('resize', changed);
  },
);
