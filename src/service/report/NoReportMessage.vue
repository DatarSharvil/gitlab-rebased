<script setup lang="ts">
import { DISCLOSURE_PANEL, disclosureItemClasses } from '~/web/components/rebased/disclosureDropdown';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import { type YearAt, yearItems } from '~/web/components/yearMenu';
import { HOME_PAGE } from '~/web/index/invitation';
import { missing } from './naming';

interface Props {
  subject: string;
  year?: string;
  years: readonly YearAt[];
}

const { subject, year = undefined, years } = defineProps<Props>();
</script>

<template>
  <h1 class="view-title gl-text-strong">Nothing here yet</h1>
  <p class="gl-font-monospace gl-font-[500] text-[13px] leading-[1.6] gl-text-subtle">
    There is no {{ missing(year, years.length > 0) }} for <strong class="gl-text-strong">@{{ subject }}</strong>.
  </p>
  <div v-if="years.length > 0" class="gl-mt-5 gl-flex gl-justify-center">
    <ul aria-label="Years held" :class="DISCLOSURE_PANEL">
      <li v-for="item in yearItems(years)" :key="item.href">
        <a :href="item.href" :class="disclosureItemClasses(item.current)">{{ item.text }}</a>
      </li>
    </ul>
  </div>
  <p class="gl-mt-5"><RebasedButton category="tertiary" :href="HOME_PAGE">Gather your own year</RebasedButton></p>
</template>
