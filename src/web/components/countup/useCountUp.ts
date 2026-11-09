import { computed, type MaybeRefOrGetter, onScopeDispose, type Ref, shallowRef, toValue, watch } from 'vue';
import { useReducedMotion } from '../composables/useReducedMotion';
import { type CountTiming, countedAt } from './countUp';

export function useCountUp(
  targets: () => readonly number[],
  timing: MaybeRefOrGetter<CountTiming>,
): Readonly<Ref<readonly number[]>> {
  const reduced = useReducedMotion();
  const counted = shallowRef<readonly number[]>([]);
  let frame = 0;

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const count = (values: readonly number[]) => {
    stop();
    if (reduced.value) {
      counted.value = values;
      return;
    }
    const start = performance.now();
    const counting = toValue(timing);
    const tick = () => {
      const elapsed = performance.now() - start;
      counted.value = values.map((value, index) => countedAt(value, index, elapsed, counting));
      frame = counted.value.every((value, index) => value === values[index]) ? 0 : requestAnimationFrame(tick);
    };
    tick();
  };

  watch(targets, count, { immediate: true });
  watch(reduced, (still) => {
    if (still) count(targets());
  });
  onScopeDispose(stop);

  return computed(() => counted.value);
}
