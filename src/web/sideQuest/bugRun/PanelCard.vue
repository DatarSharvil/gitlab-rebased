<script setup lang="ts">
const {
  eyebrow = '',
  title,
  heading = 'h2',
} = defineProps<{ eyebrow?: string; title: string; heading?: 'h1' | 'h2' }>();
</script>

<template>
  <div class="card">
    <p v-if="eyebrow" class="eyb">{{ eyebrow }}</p>
    <component :is="heading" class="title">{{ title }}</component>
    <slot />
  </div>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: clamp(8px, 3cqh, 14px);
  width: 100%;
  max-width: 420px;
}
.eyb {
  margin: 0;
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  color: var(--fg2);
}
.title {
  margin: 0;
  font: 600 clamp(32px, 12cqh, 56px) / 0.92 var(--f-sans);
  letter-spacing: -0.045em;
}
</style>
