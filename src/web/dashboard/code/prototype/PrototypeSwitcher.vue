<!-- PROTOTYPE for #573, throwaway: floating variant switcher, ← and → cycle. -->
<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';

const props = defineProps<{ variants: readonly { key: string; name: string }[] }>();
const current = defineModel<string>({ required: true });

const step = (by: number) => {
  const index = props.variants.findIndex(({ key }) => key === current.value);
  current.value = props.variants[(index + by + props.variants.length) % props.variants.length].key;
};

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

const onKey = (event: KeyboardEvent) => {
  if (typing(event.target)) return;
  if (event.key === 'ArrowLeft') step(-1);
  if (event.key === 'ArrowRight') step(1);
};

onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <div
    class="gl-fixed gl-flex gl-items-center gl-gap-3 gl-rounded-full gl-px-3 gl-py-2 gl-font-monospace gl-text-sm gl-whitespace-nowrap"
    style="bottom: 16px; left: 50%; transform: translateX(-50%); z-index: 9999; background: #111; color: #fff; box-shadow: 0 4px 16px rgb(0 0 0 / 40%)"
  >
    <button type="button" class="gl-px-2" aria-label="Previous variant" @click="step(-1)">←</button>
    <span>
      PROTOTYPE {{ current }} ({{ variants.find(({ key }) => key === current)?.name }})
    </span>
    <button type="button" class="gl-px-2" aria-label="Next variant" @click="step(1)">→</button>
  </div>
</template>
