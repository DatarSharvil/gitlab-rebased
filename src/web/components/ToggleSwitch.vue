<script setup lang="ts">
defineProps<{ label: string }>();

const on = defineModel<boolean>({ required: true });
</script>

<template>
  <div class="flex items-center">
    <label class="relative inline-flex items-center cursor-pointer">
      <input v-model="on" type="checkbox" class="sr-only peer" />
      <div
        class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
      ></div>
      <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300 whitespace-nowrap">{{ label }}</span>
    </label>
  </div>
</template>
