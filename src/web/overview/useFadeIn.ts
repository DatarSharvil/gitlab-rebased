import { gsap } from 'gsap';
import { onMounted, useTemplateRef } from 'vue';

export function useFadeIn(refName: string, delay = 0): void {
  const element = useTemplateRef<HTMLElement>(refName);

  onMounted(() => {
    if (element.value) {
      gsap.fromTo(element.value, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.8, ease: 'power2.out', delay });
    }
  });
}
