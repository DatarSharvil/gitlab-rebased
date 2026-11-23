<script setup lang="ts">
import { ref } from 'vue';
import RebasedAvatar from '../../components/rebased/RebasedAvatar.vue';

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
    <div class="gl-flex gl-flex-col gl-items-center gl-gap-3 gl-bg-subtle gl-rounded-lg gl-p-5 gl-text-center">
      <RebasedAvatar :entity-name="username" :size="64" />
      <a
        :href="`${instanceUrl}/${username}`"
        target="_blank"
        rel="noopener noreferrer"
        class="gl-heading-4 gl-text-link hover:gl-underline gl-m-0"
      >
        @{{ username }}
      </a>
      <dl class="gl-grid gl-grid-cols-2 gl-gap-3 gl-w-full">
        <div v-for="figure in figures" :key="figure.label" class="gl-flex gl-flex-col-reverse">
          <dt class="gl-text-xs gl-text-subtle">{{ figure.label }}</dt>
          <dd class="gl-text-size-h2 gl-font-bold gl-text-strong gl-m-0">{{ figure.value }}</dd>
        </div>
      </dl>
    </div>
    <ul class="gl-max-h-62 gl-overflow-y-auto gl-space-y-3">
      <slot />
    </ul>
  </section>
</template>
