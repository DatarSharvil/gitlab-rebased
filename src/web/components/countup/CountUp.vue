<script setup lang="ts">
import { computed } from 'vue';
import { formatFigure } from '../figureFormat';
import { type Ease, easeOutExpo } from './countUp';
import { useCountUp } from './useCountUp';

const props = withDefaults(
  defineProps<{
    endVal: number | string;
    duration?: number;
    delay?: number;
    decimalPlaces?: number;
    ease?: Ease;
  }>(),
  {
    duration: 2.5,
    delay: 0,
    decimalPlaces: 0,
    ease: easeOutExpo,
  },
);

const end = computed(() => Number(props.endVal));
const counted = useCountUp(
  () => (Number.isFinite(end.value) ? [end.value] : []),
  () => ({ duration: props.duration * 1000, delay: props.delay * 1000, ease: props.ease }),
);

const show = (value: number) => formatFigure(value, { decimalPlaces: props.decimalPlaces });
const finalFigure = computed(() => (Number.isFinite(end.value) ? show(end.value) : String(props.endVal)));
const figure = computed(() => {
  const [value] = counted.value;
  return value === undefined ? finalFigure.value : show(value);
});
</script>

<template>
  <span>
    <span class="gl-relative gl-inline-block gl-tabular-nums">
      <span class="gl-invisible" aria-hidden="true">{{ finalFigure }}</span>
      <span class="gl-absolute gl-top-0 gl-right-0 gl-whitespace-nowrap">{{ figure }}</span>
    </span>
  </span>
</template>
