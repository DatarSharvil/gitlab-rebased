import { sharedFlag } from '../../../components/composables/sharedFlag';

/** GitLab's `sm` breakpoint, where the stylesheet's responsive variants start. */
export const MOBILE_BREAKPOINT = 576;

export const useIsMobile = sharedFlag(
  () => window.innerWidth < MOBILE_BREAKPOINT,
  (changed) => {
    window.addEventListener('resize', changed);
    return () => window.removeEventListener('resize', changed);
  },
);
