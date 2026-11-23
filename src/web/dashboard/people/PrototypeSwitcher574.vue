<script setup lang="ts">
// PROTOTYPE for #574, throwaway. Never merge.
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { go, VARIANTS, variant } from './prototype574';

const at = computed(() => VARIANTS.findIndex(({ key }) => key === variant.value));
const current = computed(() => VARIANTS[at.value]);
const step = (by: number) => go(VARIANTS[(at.value + by + VARIANTS.length) % VARIANTS.length].key);

const onKey = (event: KeyboardEvent) => {
  const target = event.target as HTMLElement | null;
  if (target?.closest('input, textarea, select, [contenteditable]')) return;
  if (event.key === 'ArrowLeft') step(-1);
  if (event.key === 'ArrowRight') step(1);
};

onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <div
    style="
      position: fixed;
      bottom: 16px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 9999;
      display: flex;
      gap: 12px;
      align-items: center;
      padding: 8px 16px;
      border-radius: 999px;
      background: #ff00aa;
      color: white;
      font: 600 14px system-ui;
      box-shadow: 0 4px 16px rgb(0 0 0 / 0.35);
    "
  >
    <button type="button" aria-label="Previous variant" @click="step(-1)">◀</button>
    <span>PROTOTYPE #574 · {{ current.key }} ({{ current.name }})</span>
    <button type="button" aria-label="Next variant" @click="step(1)">▶</button>
  </div>
</template>
