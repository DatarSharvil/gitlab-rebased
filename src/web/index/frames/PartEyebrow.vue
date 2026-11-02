<script setup lang="ts">
const { text } = defineProps<{ text: string }>();
</script>

<template>
  <p
    aria-hidden="true"
    data-eyebrow
    class="gl-pointer-events-none gl-absolute gl-right-6 gl-top-11 gl-whitespace-nowrap gl-font-monospace gl-text-sm tracking-[.16em] text-(--mute) md:gl-right-12 md:gl-top-10"
  >
    {{ text }}
  </p>
</template>
