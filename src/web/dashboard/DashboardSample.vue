<script setup lang="ts">
import NewStoryGround from '~/service/surface/NewStoryGround.vue';
import { REST } from '~/service/surface/storyLights';
import type { Treatment } from '~/service/surface/treatment';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import RebasedIcon from '../components/rebased/RebasedIcon.vue';
import KpiStrip from './KpiStrip.vue';
import TrendChart from './TrendChart.vue';

const { treatment = 'today' } = defineProps<{ treatment?: Treatment }>();

const KPIS = [
  { title: 'Merge requests', value: 39 },
  { title: 'Reviews', value: 103 },
  { title: 'Comments', value: 54 },
  { title: 'Issues', value: 84 },
];

const TREND = {
  categories: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  data: {
    authored: [2, 1, 3, 2, 1, 2, 3, 16, 2, 3, 2, 2],
    reviewed: [5, 4, 9, 7, 6, 8, 11, 21, 9, 10, 7, 6],
  },
};

const DESCRIPTION = 'Your year at GitLab, rebased. Discover your contributions, collaborations, and impact.';
</script>

<template>
  <div v-if="treatment === 'new'" class="rb-dash-page">
    <NewStoryGround :gathering="REST" mode="dashboard" />
    <div class="rb-dash">
      <header class="title">
        <h1 class="rb-cover">Rebased <span>2026</span></h1>
        <p>{{ DESCRIPTION }}</p>
      </header>
      <main>
        <RebasedCard><KpiStrip :kpis="KPIS" :capabilities="EVERY_CAPABILITY" /></RebasedCard>
        <RebasedCard title="Merge requests by month" description="Authored and reviewed">
          <TrendChart :trend="TREND" view="monthly" value-axis="Number of merge requests" />
        </RebasedCard>
      </main>
    </div>
  </div>
  <div v-else class="gl-min-h-screen gl-w-full gl-max-w-[96rem] gl-mx-auto gl-px-5 gl-pt-11 gl-pb-12">
    <header class="gl-py-8 gl-text-center">
      <h1 class="gl-flex gl-flex-col gl-items-center gl-gap-2 gl-heading-display gl-mb-0">
        <span>GitLab</span>
        <span class="gl-flex gl-items-center gl-gap-3">
          <span>Rebased</span>
          <RebasedIcon name="tanuki" :size="24" />
          <span class="gl-tabular-nums">2026</span>
        </span>
      </h1>
      <p class="gl-text-400 gl-leading-24 gl-text-subtle gl-max-w-62 gl-mx-auto gl-mt-5">{{ DESCRIPTION }}</p>
    </header>
    <div class="gl-flex gl-flex-col gl-gap-5">
      <RebasedCard><KpiStrip :kpis="KPIS" :capabilities="EVERY_CAPABILITY" /></RebasedCard>
      <RebasedCard title="Merge requests by month" description="Authored and reviewed">
        <TrendChart :trend="TREND" view="monthly" value-axis="Number of merge requests" />
      </RebasedCard>
    </div>
  </div>
</template>
