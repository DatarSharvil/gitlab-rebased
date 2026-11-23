<script setup lang="ts">
import { DISCLOSURE_PANEL, disclosureItemClasses } from '~/web/components/rebased/disclosureDropdown';
import { type YearAt, yearItems } from '~/web/components/yearMenu';
import { missing } from './naming';

interface Props {
  subject: string;
  year?: string;
  years: readonly YearAt[];
}

const { subject, year = undefined, years } = defineProps<Props>();
</script>

<template>
  <h1 class="gl-text-700-fixed gl-leading-32 gl-font-bold">Nothing here yet</h1>
  <p class="gl-mt-3">There is no {{ missing(year, years.length > 0) }} for <strong>@{{ subject }}</strong>.</p>
  <div v-if="years.length > 0" class="gl-mt-5 gl-flex gl-justify-center">
    <ul aria-label="Years held" :class="DISCLOSURE_PANEL">
      <li v-for="item in yearItems(years)" :key="item.href">
        <a :href="item.href" :class="disclosureItemClasses(item.current)">{{ item.text }}</a>
      </li>
    </ul>
  </div>
</template>
