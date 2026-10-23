<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import { stageGeometry } from '../stage';
import { coverEyebrow } from './coverStage';

const root = useTemplateRef<HTMLElement>('root');
const size = ref({ width: 0, height: 0 });
const at = computed(() => coverEyebrow(stageGeometry(size.value.width, size.value.height)));

let resizing: ResizeObserver | undefined;

onMounted(() => {
  const measure = () => {
    size.value = { width: root.value?.clientWidth ?? 0, height: root.value?.clientHeight ?? 0 };
  };
  resizing = new ResizeObserver(measure);
  if (root.value) resizing.observe(root.value);
  measure();
});

onUnmounted(() => resizing?.disconnect());
</script>

<template>
  <div ref="root" class="gl-pointer-events-none gl-absolute gl-inset-0">
    <p
      class="gl-absolute gl-whitespace-nowrap gl-font-monospace gl-text-sm gl-leading-28 tracking-[.12em] text-(--ink) md:gl-text-lg md:tracking-[.16em]"
      :style="{ right: `${at.right}px`, top: `${at.middle - 14}px` }"
    >
      BUILD WITH GITLAB
    </p>
  </div>
</template>
