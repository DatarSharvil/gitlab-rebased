<script setup lang="ts">
const props = defineProps<{ for: string; text: string }>();
</script>

<template>
  <label :for="props.for" class="tile-label gl-mb-3 gl-block gl-text-default">{{ props.text }}</label>
</template>
