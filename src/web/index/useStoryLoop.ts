import { onMounted, onUnmounted, type ShallowRef, type WatchSource, watch } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import type { GridPoint } from './stage';

export const useStoryLoop = (
  element: Readonly<ShallowRef<HTMLElement | null>>,
  draw: (time: number, pointer: GridPoint | undefined) => boolean,
  changes: WatchSource,
) => {
  const reduced = useReducedMotion();
  let pointer: GridPoint | undefined;
  let looping = 0;

  const loop = (now: number) => {
    looping = draw(now / 1000, pointer) && !reduced.value ? requestAnimationFrame(loop) : 0;
  };

  const redraw = () => {
    if (!looping) looping = requestAnimationFrame(loop);
  };

  const point = (event: PointerEvent) => {
    const box = element.value?.getBoundingClientRect();
    pointer =
      box && event.pointerType !== 'touch' ? { x: event.clientX - box.left, y: event.clientY - box.top } : undefined;
    redraw();
  };

  const unpoint = () => {
    pointer = undefined;
    redraw();
  };

  watch([changes, reduced], redraw);

  let resizing: ResizeObserver | undefined;

  onMounted(() => {
    resizing = new ResizeObserver(redraw);
    if (element.value) resizing.observe(element.value);
    window.addEventListener('pointermove', point, { passive: true });
    document.documentElement.addEventListener('pointerleave', unpoint);
    window.addEventListener('blur', unpoint);
    redraw();
  });

  onUnmounted(() => {
    cancelAnimationFrame(looping);
    resizing?.disconnect();
    window.removeEventListener('pointermove', point);
    document.documentElement.removeEventListener('pointerleave', unpoint);
    window.removeEventListener('blur', unpoint);
  });

  return reduced;
};
