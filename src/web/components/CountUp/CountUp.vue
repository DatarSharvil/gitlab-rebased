<script setup lang="ts">
import { CountUp } from 'countup.js';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { countUpFigure } from './figure';

const props = withDefaults(
  defineProps<{
    endVal: number | string;
    duration?: number | string;
    decimalPlaces?: number;
  }>(),
  {
    duration: 2.5,
    decimalPlaces: 0,
  },
);

const elRef = ref<HTMLElement>();
const finalFigure = computed(() => {
  const end = Number(props.endVal);
  return Number.isFinite(end) ? countUpFigure(end, props.decimalPlaces) : String(props.endVal);
});
let countUp: CountUp | undefined;

function start() {
  if (!elRef.value) return;
  countUp = new CountUp(elRef.value, Number(props.endVal), {
    startVal: 0,
    duration: Number(props.duration),
    decimalPlaces: props.decimalPlaces,
  });
  if (countUp.error) {
    console.error('[vue-countup-v3]', countUp.error);
  }
  countUp.start();
}

watch(() => props.endVal, start);

onMounted(start);

onUnmounted(() => {
  countUp?.reset();
});
</script>

<template>
  <div class="countup-wrap">
    <slot name="prefix"></slot>
    <span class="gl-relative gl-inline-block gl-tabular-nums">
      <span class="gl-invisible" aria-hidden="true">{{ finalFigure }}</span>
      <span ref="elRef" class="gl-absolute gl-top-0 gl-right-0 gl-whitespace-nowrap"> </span>
    </span>
    <slot name="suffix"></slot>
  </div>
</template>
