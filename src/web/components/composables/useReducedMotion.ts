import { sharedFlag } from './sharedFlag';

export const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

export const useReducedMotion = sharedFlag(
  () => window.matchMedia(REDUCED_MOTION).matches,
  (changed) => {
    const query = window.matchMedia(REDUCED_MOTION);
    query.addEventListener('change', changed);
    return () => query.removeEventListener('change', changed);
  },
);
