<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { CalendarHeatmap } from 'vue3-calendar-heatmap';
import 'vue3-calendar-heatmap/dist/style.css';
import type { RunCapabilities } from '~/shared/capabilities';
import { useDarkMode } from '../components/composables/useDarkMode';
import { type ActivitySources, activityDays, CONTRIBUTION_WEIGHTS } from '../figures/activity';
import { useFadeIn } from './useFadeIn';

const props = defineProps<ActivitySources & { gitlabYear: string; capabilities: RunCapabilities }>();

useFadeIn('container');
const isVisible = ref(false);
const isDark = useDarkMode();

const describedWeights = computed(() =>
  CONTRIBUTION_WEIGHTS.filter((entry) => entry.capability === null || props.capabilities[entry.capability]),
);

const contributionData = computed(() =>
  Array.from(activityDays(props, props.gitlabYear).entries()).map(([date, count]) => ({
    date,
    count,
  })),
);

const totalContributions = computed(() => contributionData.value.reduce((sum, d) => sum + d.count, 0));
const activeDays = computed(() => contributionData.value.length);
const maxContributions = computed(() => Math.max(...contributionData.value.map((d) => d.count), 0));

const endDate = computed(() => `${props.gitlabYear}-12-31`);

const colorRange = computed(() => {
  if (isDark.value) {
    return ['#1a1a1a', '#5c2c1e', '#8b4513', '#c2410c', '#fc6d26', '#fca326'];
  }
  return ['#f5f5f5', '#fde8e0', '#fcd1c2', '#fca86a', '#fc6d26', '#e24329'];
});

onMounted(() => {
  setTimeout(() => {
    isVisible.value = true;
  }, 100);
});
</script>

<template>
  <div ref="container" class="gl-p-6">
    <div class="gl-flex gl-flex-col lg:gl-flex-row lg:gl-items-center lg:gl-justify-between gl-mb-6">
      <div>
        <h2 class="gl-text-size-h2 gl-leading-28 gl-font-bold gl-text-strong gl-mb-2">Contribution Activity</h2>
        <p class="gl-text-base gl-leading-20 gl-text-subtle">Your GitLab contributions throughout {{ gitlabYear }}</p>
      </div>
      <div class="gl-flex gl-gap-6 gl-mt-5 lg:gl-mt-0">
        <div class="gl-text-center">
          <div class="gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong">
            {{ totalContributions.toLocaleString() }}
          </div>
          <div class="gl-text-sm gl-leading-16 gl-text-subtle">contributions</div>
        </div>
        <div class="gl-text-center">
          <div class="gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong">{{ activeDays }}</div>
          <div class="gl-text-sm gl-leading-16 gl-text-subtle">active days</div>
        </div>
        <div class="gl-text-center">
          <div class="gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong">{{ maxContributions }}</div>
          <div class="gl-text-sm gl-leading-16 gl-text-subtle">max in a day</div>
        </div>
      </div>
    </div>

    <div class="heatmap-container gl-overflow-x-auto gl-pb-5">
      <div class="gl-min-w-88">
        <div v-if="!isVisible">
          <div class="gl-flex gl-gap-2">
            <div v-for="week in 53" :key="week" class="gl-flex gl-flex-col gl-gap-2">
              <div v-for="day in 7" :key="day" class="gl-w-4 gl-h-4 gl-rounded-base gl-animate-skeleton-loader"></div>
            </div>
          </div>
        </div>
        <CalendarHeatmap
          v-else
          :values="contributionData"
          :end-date="endDate"
          :range-color="colorRange"
          :dark-mode="isDark"
          :round="2"
          :max="Math.max(maxContributions, 10)"
          tooltip-unit="contributions"
          class="contribution-heatmap"
        />
      </div>
    </div>

    <div class="gl-flex gl-items-center gl-justify-between gl-mt-5">
      <div class="gl-text-sm gl-leading-16 gl-text-subtle gl-max-w-62">
        <details class="gl-cursor-pointer">
          <summary class="hover:gl-text-default">How are contributions calculated?</summary>
          <div class="gl-mt-3 gl-pl-3 gl-border-l-2 gl-border-default">
            <p v-for="entry in describedWeights" :key="entry.label" class="gl-mb-2">
              • {{ entry.label }}: <span class="gl-font-monospace">+{{ entry.weight }}</span>
            </p>
          </div>
        </details>
      </div>
      <div class="gl-flex gl-items-center gl-gap-3 gl-text-sm gl-leading-16 gl-text-subtle">
        <span>Less</span>
        <div class="gl-flex gl-gap-2">
          <div
            v-for="(color, i) in colorRange"
            :key="i"
            class="gl-w-4 gl-h-4 gl-rounded-base"
            :style="{ backgroundColor: color }"
          ></div>
        </div>
        <span>More</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.heatmap-container {
  scrollbar-width: thin;
  scrollbar-color: var(--gl-border-color-strong) transparent;
}

.heatmap-container::-webkit-scrollbar {
  height: 6px;
}

.heatmap-container::-webkit-scrollbar-track {
  background: transparent;
}

.heatmap-container::-webkit-scrollbar-thumb {
  background-color: var(--gl-border-color-strong);
  border-radius: 3px;
}

:deep(.vch__container) {
  width: 100%;
}

:deep(.vch__legend) {
  display: none;
}
</style>
