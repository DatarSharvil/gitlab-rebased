<script setup lang="ts">
import { type GatheredYear, yearUntil } from '~/shared/years';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import { pageHref } from '~/web/components/sitePages';

interface Props {
  subject: string;
  year?: string;
  years: readonly GatheredYear[];
  page?: string;
}

const { subject, year = undefined, years, page = '' } = defineProps<Props>();
</script>

<template>
  <nav
    v-if="years.length > 0"
    aria-label="Years with a report"
    class="gl-flex gl-items-center gl-gap-2 gl-rounded-lg gl-border-1 gl-border-default gl-bg-default gl-p-2"
  >
    <RebasedButton
      v-for="held in years"
      :key="held.year"
      :href="pageHref(`/${encodeURIComponent(subject)}/${held.year}`, page)"
      category="tertiary"
      :selected="held.year === year"
      :aria-current="held.year === year ? 'page' : undefined"
    >
      {{ yearUntil(held) }}
    </RebasedButton>
  </nav>
</template>
