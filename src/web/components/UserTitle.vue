<script setup lang="ts">
defineProps<{
  currentUser: string;
  title: string;
  instanceUrl: string;
}>();
</script>

<template>
  <div class="gl-flex gl-flex-col sm:gl-flex-row gl-gap-3 gl-mb-5">
    <a
      class="gl-text-size-h2 gl-leading-28 sm:gl-text-700-fixed sm:gl-leading-32 gl-font-bold gl-text-link gl-transition-colors"
      :href="`${instanceUrl}/${currentUser}`"
      target="_blank"
      rel="noopener noreferrer"
    >
      {{ `@${currentUser}'s` }}
    </a>
    <h2 class="gl-text-size-h2 gl-leading-28 sm:gl-text-700-fixed sm:gl-leading-32 gl-font-bold gl-text-strong">
      {{ title }}
    </h2>
  </div>
</template>
