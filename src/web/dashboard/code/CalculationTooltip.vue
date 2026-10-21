<script setup lang="ts">
import RebasedIcon from '../../components/rebased/RebasedIcon.vue';

defineProps<{
  title: string;
  methodology: string;
  source: string;
}>();
</script>

<template>
  <div class="group gl-relative gl-inline-block">
    <div class="gl-cursor-help gl-inline-flex gl-items-center">
      <slot></slot>
      <RebasedIcon name="information-o" :size="14" class="gl-ml-2 gl-text-subtle hover:gl-text-default" />
    </div>
    <div
      class="gl-opacity-0 gl-invisible group-hover:gl-opacity-10 group-hover:gl-visible gl-absolute gl-z-4 gl-w-31 gl-p-5 gl-mt-3 gl-text-base gl-leading-20 gl-bg-overlap gl-rounded-lg gl-shadow-lg gl-border-1 gl-border-default gl-transition-all gl-duration-medium gl-ease"
      style="left: 50%; transform: translateX(-50%); min-width: 250px"
    >
      <div class="gl-absolute -gl-top-3 gl-left-0 gl-right-0 gl-h-3 gl-bg-transparent"></div>

      <h4 class="gl-heading-6 gl-mb-3">{{ title }}</h4>
      <p class="gl-text-subtle gl-mb-3">{{ methodology }}</p>
      <a
        :href="source"
        target="_blank"
        rel="noopener noreferrer"
        class="gl-text-success hover:gl-underline gl-text-sm gl-leading-16 gl-inline-flex gl-items-center"
      >
        Source
        <RebasedIcon name="external-link" :size="12" class="gl-ml-2" />
      </a>
    </div>
  </div>
</template>
