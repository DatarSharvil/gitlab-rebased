<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { CalendarHeatmap } from 'vue3-calendar-heatmap';
import 'vue3-calendar-heatmap/dist/style.css';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import { chartTheme, inkedCells, type Tile, tileWidth } from '../../components/charts';
import { useChart } from '../../components/composables/useChart';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import { type ActivitySources, activityDays } from '../../figures/activity';
import { calendarLook, contributionLevel, textureId } from './contributionLevels';

const props = defineProps<ActivitySources & { gitlabYear: string; capabilities: RunCapabilities }>();

const isVisible = ref(false);
const { chart } = useChart([]);
const look = computed(() => calendarLook(chartTheme(chart.value.surface, (tile: Tile) => tile)));

const days = computed(() => activityDays(props, props.gitlabYear));

// CalendarHeatmap shades a day by its share of `max`, so it is handed the level and the tooltip the count.
const contributionData = computed(() =>
  [...days.value].map(([day, count]) => ({ date: new Date(`${day}T00:00:00`), count: contributionLevel(count) })),
);

const dayOf = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const tooltip = ({ date }: { date: Date }): string => look.value.tooltip(days.value.get(dayOf(date)) ?? 0, date);

const totalContributions = computed(() => [...days.value.values()].reduce((sum, count) => sum + count, 0));
const activeDays = computed(() => days.value.size);
const maxContributions = computed(() => Math.max(...days.value.values(), 0));

const endDate = computed(() => `${props.gitlabYear}-12-31`);

onMounted(() => {
  setTimeout(() => {
    isVisible.value = true;
  }, 100);
});
</script>

<template>
  <RebasedCard
    variant="unboxed"
    title="Contribution activity"
    :description="`Your GitLab contributions throughout ${gitlabYear} (in UTC)`"
  >
    <template #actions>
      <div class="gl-flex gl-gap-5">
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
    </template>

    <div class="gl-overflow-x-auto gl-pb-5">
      <div class="gl-min-w-88">
        <svg width="0" height="0" class="gl-absolute" aria-hidden="true">
          <defs>
            <pattern
              v-for="(tile, level) in look.textures"
              :id="textureId(level)"
              :key="level"
              patternUnits="userSpaceOnUse"
              :width="tileWidth(tile)"
              :height="tileWidth(tile)"
            >
              <rect
                v-for="[ x, y ] in inkedCells(tile)"
                :key="`${x},${y}`"
                :x="x * tile.cell"
                :y="y * tile.cell"
                :width="tile.cell"
                :height="tile.cell"
                :fill="tile.color"
              />
            </pattern>
          </defs>
        </svg>
        <div v-if="!isVisible">
          <div class="gl-flex gl-gap-2">
            <div v-for="week in 53" :key="week" class="gl-flex gl-flex-col gl-gap-2">
              <div v-for="day in 7" :key="day" class="gl-w-4 gl-h-4 gl-animate-skeleton-loader"></div>
            </div>
          </div>
        </div>
        <CalendarHeatmap
          v-else
          :values="contributionData"
          :end-date="endDate"
          :range-color="look.range"
          :round="0"
          :max="4"
          :tooltip-formatter="tooltip"
          class="contribution-heatmap"
        />
      </div>
    </div>

    <div class="gl-flex gl-items-center gl-justify-between gl-mt-5">
      <div class="gl-text-sm gl-leading-16 gl-text-subtle gl-max-w-62">
        <CapabilityNotice v-if="!capabilities.activityEvents" capability="activityEvents" layout="inline" />
      </div>
      <div class="gl-flex gl-items-center gl-gap-3 gl-text-sm gl-leading-16 gl-text-subtle">
        <span>Less</span>
        <div class="gl-flex gl-gap-2">
          <svg v-for="(fill, i) in look.fills" :key="i" class="gl-w-4 gl-h-4" viewBox="0 0 8 8" aria-hidden="true">
            <rect x="0.5" y="0.5" width="7" height="7" :style="{ fill }" :stroke="look.edge" />
          </svg>
        </div>
        <span>More</span>
      </div>
    </div>
  </RebasedCard>
</template>

<style scoped>
:deep(.vch__container) {
  width: 100%;
}

:deep(.vch__legend) {
  display: none;
}

:deep(svg.vch__wrapper) {
  font-family: inherit;
}

:deep(svg.vch__wrapper text.vch__month__label),
:deep(svg.vch__wrapper text.vch__day__label) {
  fill: v-bind("look.label");
  font-size: 9px;
}

:deep(svg.vch__wrapper rect.vch__day__square) {
  stroke: v-bind("look.edge");
  stroke-width: 1px;
}

:deep(svg.vch__wrapper rect.vch__day__square:hover) {
  stroke: v-bind("look.hover");
  stroke-width: 1.5px;
}

:global([data-tippy-root] .tippy-box) {
  background: none;
}

:global([data-tippy-root] .tippy-content) {
  padding: 0;
}

:global([data-tippy-root] .tippy-arrow) {
  display: none;
}
</style>
