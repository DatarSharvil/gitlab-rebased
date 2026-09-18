import type { Ref } from 'vue';
import { ref, watch } from 'vue';
import { useIsMobile } from '../components/composables/useIsMobile';

export function useOpenOnWide(): Ref<boolean> {
  const isMobile = useIsMobile();
  const isOpen = ref(!isMobile.value);

  watch(isMobile, (mobile) => {
    isOpen.value = !mobile;
  });

  return isOpen;
}
