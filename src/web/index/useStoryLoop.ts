import { onMounted, onUnmounted, type ShallowRef, type WatchSource, watch } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';

export const useStoryLoop = (
  element: Readonly<ShallowRef<HTMLElement | null>>,
  draw: (time: number) => boolean,
  changes: WatchSource,
) => {
  const reduced = useReducedMotion();
  let looping = 0;

  const loop = (now: number) => {
    looping = draw(now / 1000) && !reduced.value ? requestAnimationFrame(loop) : 0;
  };

  const redraw = () => {
    if (!looping) looping = requestAnimationFrame(loop);
  };

  watch([changes, reduced], redraw);

  let resizing: ResizeObserver | undefined;

  onMounted(() => {
    resizing = new ResizeObserver(redraw);
    if (element.value) resizing.observe(element.value);
    redraw();
  });

  onUnmounted(() => {
    cancelAnimationFrame(looping);
    resizing?.disconnect();
  });

  return reduced;
};
