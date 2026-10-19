<script setup lang="ts">
defineProps<{
  currentUser: string;
  title: string;
  instanceUrl: string;
}>();
</script>

<template>
  <span>
    <a
      class="gl-text-link gl-transition-colors"
      :href="`${instanceUrl}/${currentUser}`"
      target="_blank"
      rel="noopener noreferrer"
      >{{ `@${currentUser}'s` }}</a
    >
    {{ title }}
  </span>
</template>
