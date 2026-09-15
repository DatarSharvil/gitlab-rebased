import type { Ref } from 'vue';
import { ref, watch } from 'vue';
import { useIsMobile } from '../components/composables/useIsMobile';

export function useOpenOnWide(): Ref<boolean> {
  const isMobile = useIsMobile();
  const isOpen = ref(!isMobile.value);

  // Watching the flag, not the width: a reader's own toggle stands until the breakpoint is next crossed.
  watch(isMobile, (mobile) => {
    isOpen.value = !mobile;
  });

  return isOpen;
}
