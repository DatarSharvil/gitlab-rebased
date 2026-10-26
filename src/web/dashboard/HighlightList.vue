<script setup lang="ts">
import type { Highlight } from './highlights';

defineProps<{ highlights: Highlight[] }>();
</script>

<template>
  <dl
    v-if="highlights.length"
    class="gl-grid gl-grid-cols-1 md:gl-grid-cols-2 gl-gap-5 gl-mt-5 gl-text-base gl-leading-20"
  >
    <div v-for="highlight in highlights" :key="highlight.label">
      <dt class="gl-text-subtle">{{ highlight.label }}</dt>
      <dd class="gl-wrap-break-word">
        <a
          v-if="highlight.webUrl"
          :href="highlight.webUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="gl-text-link gl-font-semibold"
          >{{
            highlight.named
          }}</a
        ><span v-else-if="highlight.named" class="gl-font-semibold">{{ highlight.named }}</span
        ><template v-if="highlight.named"> · </template>{{ highlight.figure }}
      </dd>
    </div>
  </dl>
</template>
