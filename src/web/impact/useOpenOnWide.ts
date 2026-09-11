import type { Ref } from 'vue';
import { ref, watch } from 'vue';
import { useIsMobile } from '../components/composables/useIsMobile';

/**
 * Whether a panel that would take most of a narrow screen is open: closed below the mobile
 * breakpoint, open above it, decided again each time the viewport crosses it. A reader who toggles
 * it in between keeps that until the next crossing.
 */
export function useOpenOnWide(): Ref<boolean> {
  const isMobile = useIsMobile();
  const isOpen = ref(!isMobile.value);

  watch(isMobile, (mobile) => {
    isOpen.value = !mobile;
  });

  return isOpen;
}
