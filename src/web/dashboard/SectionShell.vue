<script setup lang="ts">
import { computed } from 'vue';
import { DASHBOARD_HEADLINE, type DashboardSection, sectionHeading } from './dashboardLayout';

const { section, index } = defineProps<{ section: DashboardSection; index: number }>();

const heading = computed(() => sectionHeading(section, index));
</script>

<template>
  <section class="gl-py-9 md:gl-py-11" :aria-labelledby="`section-${section}`">
    <p class="game-eyebrow gl-mb-4 gl-text-subtle">{{ heading.eyebrow }}</p>
    <h2 :id="`section-${section}`" :class="DASHBOARD_HEADLINE">{{ heading.title }}</h2>
    <div class="gl-flex gl-flex-col gl-gap-9"><slot /></div>
  </section>
</template>
