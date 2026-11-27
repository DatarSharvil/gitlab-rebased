import { onScopeDispose, type Ref, ref, watch } from 'vue';
import { buildAt, CARD_MOTION, frameDue } from '../../index/game/end/cardMotion';
import { useReducedMotion } from '../composables/useReducedMotion';

export type EmblemStage = 'still' | 'pre' | 'sweep';

export interface EmblemLoopOptions {
  target: Readonly<Ref<HTMLElement | null | undefined>>;
  paint: (t: number, build?: number) => void;
  intro?: boolean;
  every?: number;
}

export const useEmblemLoop = ({ target, paint, intro = false, every = CARD_MOTION.frame }: EmblemLoopOptions) => {
  const reduced = useReducedMotion();
  const stage = ref<EmblemStage>(intro && !reduced.value ? 'pre' : 'still');
  const budget = Math.ceil(CARD_MOTION.moving / every);
  let frame = 0;
  let waiting = 0;
  let onScreen = typeof IntersectionObserver === 'undefined';
  let begun = false;

  const halt = () => {
    cancelAnimationFrame(frame);
    clearTimeout(waiting);
    frame = 0;
  };

  const still = () => {
    halt();
    stage.value = 'still';
    paint(CARD_MOTION.stillAt);
  };

  const run = () => {
    if (intro) stage.value = 'sweep';
    const start = performance.now();
    let last = Number.NEGATIVE_INFINITY;
    let drawn = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (!frameDue({ now, last, hidden: document.hidden, onScreen, every })) return;
      last = now;
      drawn += 1;
      if (drawn < budget) {
        paint(now / 1000, intro ? buildAt(now - start) : undefined);
        return;
      }
      halt();
      paint(now / 1000);
    };
    frame = requestAnimationFrame(tick);
  };

  const begin = () => {
    if (begun || reduced.value) return;
    begun = true;
    if (!intro) run();
    else
      waiting = window.setTimeout(() => {
        frame = requestAnimationFrame(run);
      }, CARD_MOTION.delay);
  };

  watch(reduced, (now) => {
    if (now) still();
  });

  watch(
    target,
    (element, _, cleanup) => {
      if (!element) return;
      if (reduced.value) return still();
      if (!intro) paint(CARD_MOTION.stillAt);
      if (typeof IntersectionObserver === 'undefined') return begin();
      const watcher = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            onScreen = entry.isIntersecting;
            if (intro ? entry.intersectionRatio >= CARD_MOTION.visible : onScreen) begin();
          }
        },
        { threshold: [0, CARD_MOTION.visible] },
      );
      watcher.observe(element);
      cleanup(() => watcher.disconnect());
    },
    { immediate: true, flush: 'post' },
  );

  onScopeDispose(halt);

  return { stage };
};
