<script setup lang="ts">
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
      <span class="gl-ml-2 gl-text-subtle hover:gl-text-default gl-text-sm gl-leading-16">ⓘ</span>
    </div>
    <div
      class="gl-opacity-0 gl-invisible group-hover:gl-opacity-10 group-hover:gl-visible gl-absolute gl-z-4 gl-w-31 gl-p-5 gl-mt-3 gl-text-base gl-leading-20 gl-bg-overlap gl-rounded-lg gl-shadow-lg gl-border-1 gl-border-default gl-transition-all gl-duration-medium gl-ease"
      style="left: 50%; transform: translateX(-50%); min-width: 250px"
    >
      <div class="gl-absolute -gl-top-3 gl-left-0 gl-right-0 gl-h-3 gl-bg-transparent"></div>

      <h4 class="gl-font-semibold gl-text-strong gl-mb-3">{{ title }}</h4>
      <p class="gl-text-subtle gl-mb-3">{{ methodology }}</p>
      <a
        :href="source"
        target="_blank"
        rel="noopener noreferrer"
        class="gl-text-success hover:gl-underline gl-text-sm gl-leading-16 gl-inline-flex gl-items-center"
      >
        Source
        <svg aria-hidden="true" class="gl-w-4 gl-h-4 gl-ml-2" viewBox="0 0 20 20" fill="currentColor">
          <path
            d="M11 3a1 1 0 100 2h2.586l-6.293 6.293a1 1 0 101.414 1.414L15 6.414V9a1 1 0 102 0V4a1 1 0 00-1-1h-5z"
          />
          <path d="M5 5a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2v-3a1 1 0 10-2 0v3H5V7h3a1 1 0 000-2H5z" />
        </svg>
      </a>
    </div>
  </div>
</template>
