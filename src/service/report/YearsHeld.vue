<script setup lang="ts">
import { computed } from 'vue';
import RebasedButton from '~/web/components/RebasedButton/RebasedButton.vue';
import { pageHref } from '~/web/components/sitePages';

interface Props {
  subject: string;
  year?: string;
  years: readonly string[];
  page?: string;
}

const { subject, year = undefined, years, page = '' } = defineProps<Props>();

const elsewhere = computed(() => years.some((held) => held !== year));
</script>

<template>
  <nav
    v-if="elsewhere"
    aria-label="Years with a report"
    class="gl-flex gl-items-center gl-gap-2 gl-rounded-lg gl-border-1 gl-border-default gl-bg-default gl-p-2"
  >
    <RebasedButton
      v-for="held in years"
      :key="held"
      :href="pageHref(`/${encodeURIComponent(subject)}/${held}`, page)"
      category="tertiary"
      :selected="held === year"
      :aria-current="held === year ? 'page' : undefined"
    >
      {{ held }}
    </RebasedButton>
  </nav>
</template>
