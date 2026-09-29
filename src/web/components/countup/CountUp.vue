<script setup lang="ts">
import { CountUp } from 'countup.js';
import { onMounted, onUnmounted, ref, watch } from 'vue';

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
    <span ref="elRef"> </span>
    <slot name="suffix"></slot>
  </div>
</template>
