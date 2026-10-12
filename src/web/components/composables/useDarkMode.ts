import { sharedFlag } from './sharedFlag';

export const useDarkMode = sharedFlag(
  () => document.documentElement.classList.contains('gl-dark'),
  (changed) => {
    const observer = new MutationObserver(changed);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  },
);
