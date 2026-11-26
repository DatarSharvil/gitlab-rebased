<script setup lang="ts">
import { useTemplateRef } from 'vue';

defineProps<{
  shown: boolean;
  light: boolean;
  number: string;
  name: string;
  objective: string;
  about: string;
  shift: number;
  encoded: { width: number; height: number; gap: number };
}>();

const title = useTemplateRef<HTMLElement>('title');
const encodedCanvas = useTemplateRef<HTMLCanvasElement>('encodedCanvas');

const titleBox = () => title.value?.getBoundingClientRect();

const encodedTarget = () => encodedCanvas.value ?? undefined;

defineExpose({ titleBox, encodedTarget });
</script>

<template>
  <div :class="['card', { on: shown, light }]" aria-hidden="true">
    <div>
      <i v-if="number">{{ number }}</i>
      <p ref="title" :style="{ '--shift': `${shift}px` }">
        <canvas
          ref="encodedCanvas"
          :style="{
            width: `${encoded.width}px`,
            height: `${encoded.height}px`,
            marginBottom: `${encoded.height ? encoded.gap : 0}px`,
          }"
        /><b>{{ name }}</b><span v-if="objective">{{ objective }}</span><small v-if="about">{{ about }}</small>
      </p>
    </div>
  </div>
</template>

<style scoped>
.card {
  position: absolute;
  inset: 0;
  z-index: 7;
  display: grid;
  place-items: center;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.2s steps(2);
}
.card.on {
  opacity: 1;
}
.card div {
  position: absolute;
  inset: 0;
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.06em;
  color: var(--fg);
}
.card i {
  font-style: normal;
  position: absolute;
  right: calc(max(24px, var(--sr)) - 8px);
  top: calc(28px + var(--st) - 6px);
  background: var(--fg);
  color: var(--bg);
  padding: 6px 8px;
  font-weight: 600;
}
.card p {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  margin: 0;
  transform: translateY(calc(-50% + var(--shift)));
  text-align: center;
  padding: 0 6vw;
}
.card canvas {
  display: block;
  margin: 0 auto;
  image-rendering: pixelated;
}
.card b {
  display: block;
  font: 600 clamp(44px, 8.5vw, 136px) / 0.92 var(--f-sans);
  letter-spacing: -0.05em;
  text-wrap: balance;
}
.card span {
  display: block;
  margin-top: 16px;
  font-size: max(12px, 2vh);
  letter-spacing: 0.06em;
}
.card small {
  display: block;
  margin-top: 8px;
  font: 400 max(11px, 1.6vh) / 1.2 var(--f-mono);
  letter-spacing: 0.02em;
  opacity: 0.62;
}
.card.light div {
  color: var(--bg);
}
.card.light i {
  background: var(--bg);
  color: var(--fg);
}
@media (prefers-reduced-motion: reduce) {
  .card {
    transition: none;
  }
}
@media (max-height: 520px) and (orientation: landscape) {
  .card i {
    top: calc(15px + var(--st) - 6px);
    right: calc(max(18px, var(--sr)) - 8px);
    font-size: 11px;
  }
  .card b {
    font-size: clamp(30px, 11vh, 60px);
  }
  .card span {
    margin-top: 10px;
  }
  .card small {
    margin-top: 6px;
  }
}
@media (max-height: 330px) and (orientation: landscape) {
  .card b {
    font-size: clamp(26px, 12vh, 44px);
  }
}
</style>
