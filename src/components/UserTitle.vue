<script setup lang="ts">
defineProps<{
  currentUser: string;
  title: string;
  instanceUrl: string;
}>();

</script>

<template>
  <div class="flex flex-col sm:flex-row gap-2 mb-4">
    <a
      class="text-xl sm:text-2xl font-bold text-blue-600 hover:text-blue-500 dark:text-blue-500 dark:hover:text-blue-400"
      :href="`${instanceUrl}/${currentUser}`"
      target="_blank"
      rel="noopener noreferrer"
    >
      {{ `@${currentUser}'s` }}
    </a>
    <h2 class="text-xl sm:text-2xl font-bold text-gray-800 dark:text-white">
      {{ title }}
    </h2>
  </div>
</template>
