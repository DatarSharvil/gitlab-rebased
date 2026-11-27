<script setup lang="ts">
import { ref } from 'vue';
import RebasedAvatar from '../../components/rebased/RebasedAvatar.vue';
import RebasedCard from '../../components/rebased/RebasedCard.vue';

defineProps<{
  username: string;
  instanceUrl: string;
  figures: { label: string; value: number | string }[];
}>();

const panel = ref<HTMLElement | null>(null);

defineExpose({ focus: () => panel.value?.focus() });
</script>

<template>
  <section
    ref="panel"
    tabindex="-1"
    :aria-label="`Work with @${username}`"
    class="gl-mt-5 gl-grid gl-grid-cols-1 md:gl-grid-cols-[16rem_1fr] gl-gap-5 focus-visible:gl-focus"
  >
    <RebasedCard variant="subtle" class="gl-flex gl-flex-col gl-items-center gl-gap-3 gl-text-center">
      <RebasedAvatar :entity-name="username" :size="64" />
      <span class="gl-heading-4 gl-m-0">
        <a :href="`${instanceUrl}/${username}`" target="_blank" rel="noopener noreferrer" class="kit-link">
          @{{ username }}
        </a>
      </span>
      <dl class="gl-grid gl-grid-cols-2 gl-gap-3 gl-w-full">
        <div v-for="figure in figures" :key="figure.label" class="gl-flex gl-flex-col-reverse">
          <dt class="gl-text-xs gl-text-subtle">{{ figure.label }}</dt>
          <dd class="gl-text-size-h2 gl-font-bold gl-text-strong gl-m-0">{{ figure.value }}</dd>
        </div>
      </dl>
    </RebasedCard>
    <ul class="gl-max-h-62 gl-overflow-y-auto gl-space-y-3">
      <slot />
    </ul>
  </section>
</template>
