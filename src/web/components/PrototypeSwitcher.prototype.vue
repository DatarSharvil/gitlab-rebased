<script setup lang="ts">
// PROTOTYPE, not for main. Flips between a prototype's variants: ← and → cycle, and ?variant= in the
// URL keeps the choice across a reload or a shared link.
import { computed, onMounted, onUnmounted } from 'vue';

const { variants, current } = defineProps<{
  variants: readonly { key: string; name: string }[];
  current: string;
}>();

const emit = defineEmits<{ pick: [key: string] }>();

const at = computed(() =>
  Math.max(
    0,
    variants.findIndex(({ key }) => key === current),
  ),
);

const go = (by: number) => {
  const next = variants[(at.value + by + variants.length) % variants.length];
  if (!next) return;
  const url = new URL(window.location.href);
  url.searchParams.set('variant', next.key);
  history.replaceState(history.state, '', url);
  emit('pick', next.key);
};

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

const keyDown = (event: KeyboardEvent) => {
  if (event.altKey || event.ctrlKey || event.metaKey || typing(event.target)) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  go(event.key === 'ArrowLeft' ? -1 : 1);
};

onMounted(() => window.addEventListener('keydown', keyDown));
onUnmounted(() => window.removeEventListener('keydown', keyDown));
</script>

<template>
  <div class="proto-switcher" role="toolbar" aria-label="Prototype variants">
    <button type="button" aria-label="Previous variant" @click="go(-1)">←</button>
    <span>
      <b>{{ variants[at]?.key }}</b> {{ variants[at]?.name }}
    </span>
    <button type="button" aria-label="Next variant" @click="go(1)">→</button>
    <slot />
  </div>
</template>

<style scoped>
.proto-switcher {
  position: fixed;
  left: 50%;
  top: 14px;
  z-index: 10000;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px;
  border-radius: 999px;
  background: #ffe600;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.45);
  color: #000;
  font: 500 13px / 1 system-ui, sans-serif;
  white-space: nowrap;
}
.proto-switcher button {
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: 999px;
  background: #000;
  color: #ffe600;
  font: 700 15px / 1 system-ui, sans-serif;
  cursor: pointer;
}
.proto-switcher b {
  font-weight: 800;
}
</style>
