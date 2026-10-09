<script setup lang="ts" generic="Kind extends string, Public, Private, Meta">
import { LineChart, ScatterChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed, useTemplateRef } from 'vue';
import VChart from 'vue-echarts';
import type { Capability } from '~/shared/capabilities';
import CapabilityNotice from '../components/CapabilityNotice.vue';
import { useDarkMode } from '../components/composables/useDarkMode';
import { useShowing } from '../components/composables/useShowing';
import SegmentedControl from '../components/SegmentedControl.vue';
import ToggleSwitch from '../components/ToggleSwitch.vue';
import type { BucketPair } from '../projections/population';
import {
  type CycleTimeChrome,
  type CycleTimeMetadata,
  type CycleTimePoint,
  type CycleTimeUnit,
  type PixelReader,
  useCycleTimeChart,
} from './cycleTime';

const props = defineProps<{
  kinds: readonly { value: Kind; label: string }[];
  family: BucketPair<Public, Private>;
  pointsOf: (records: (Public | Private)[], unit: CycleTimeUnit) => CycleTimePoint<Meta & CycleTimeMetadata>[];
  chrome: CycleTimeChrome;
  noun: string;
  endedLabel: string;
  unavailable?: Capability | null;
}>();

const kind = defineModel<Kind>('kind', { required: true });

defineSlots<{
  title(): unknown;
  facts(props: { metadata: Meta & CycleTimeMetadata }): unknown;
  below(props: { metadata: Meta & CycleTimeMetadata }): unknown;
  chips(props: { metadata: Meta & CycleTimeMetadata }): unknown;
}>();

use([
  CanvasRenderer,
  ScatterChart,
  LineChart,
  TooltipComponent,
  GridComponent,
  LegendComponent,
  DataZoomComponent,
  ToolboxComponent,
]);

const UNITS = [
  { value: 'days', label: 'Days' },
  { value: 'weeks', label: 'Weeks' },
  { value: 'months', label: 'Months' },
] as const;

const isDark = useDarkMode();

const showing = useShowing();
const { includePrivate } = showing;

const offered = computed(() => showing.offered(props.family));

const averagedHeading = computed(() => `${props.noun.charAt(0)}${props.noun.slice(1).toLowerCase()}s in average:`);

const chart = useTemplateRef<PixelReader>('chart');

const {
  timeUnit,
  showDataLabels,
  selectedItem,
  selectPoint,
  chartOption,
  longestCycleTime,
  longestCycleTimeItem,
  shortestCycleTimeItem,
} = useCycleTimeChart({
  collect: (unit) => props.pointsOf(showing.of(props.family), unit),
  chrome: () => props.chrome,
  isDark,
  chart,
});
</script>

<template>
  <div class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="flex flex-col gap-4 mb-6">
      <slot name="title" />
      <div class="flex flex-wrap gap-4">
        <SegmentedControl v-model="kind" :options="kinds" />
        <SegmentedControl v-model="timeUnit" :options="UNITS" />
        <ToggleSwitch v-model="showDataLabels" label="Show Labels" />
        <ToggleSwitch v-if="offered" v-model="includePrivate" label="Include Private" />
      </div>
    </div>

    <CapabilityNotice v-if="unavailable" :capability="unavailable" class="h-[400px]" />
    <div v-else class="h-[400px]">
      <VChart ref="chart" :option="chartOption" autoresize class="w-full h-full" @click="selectPoint" />
    </div>

    <div v-if="selectedItem && !unavailable" class="mt-6 border-t border-neutral-200 dark:border-neutral-800 pt-6">
      <div class="flex justify-between items-center mb-4">
        <h3 class="text-lg font-semibold text-neutral-900 dark:text-white">
          {{ selectedItem.type === 'individual' ? `${noun} Details` : '7-day Average Details' }}
        </h3>
        <button
          type="button"
          class="p-1 text-neutral-400 hover:text-neutral-600 dark:text-neutral-500 dark:hover:text-neutral-300 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          @click="selectedItem = null"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <title>Clear selection</title>
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <template v-if="selectedItem.type === 'individual'">
        <div class="bg-white dark:bg-neutral-950 rounded-lg shadow-sm p-4">
          <div class="flex items-center gap-2 mb-4">
            <h4 class="text-lg font-medium text-neutral-900 dark:text-white">
              {{ selectedItem.data.metadata.title }}
            </h4>
            <span
              class="px-2 py-1 rounded-full text-xs"
              :class="
                ['closed', 'merged'].includes(selectedItem.data.metadata.state)
                  ? 'bg-green-100 text-green-800'
                  : 'bg-blue-100 text-blue-800'
              "
            >
              {{ selectedItem.data.metadata.state }}
            </span>
          </div>

          <div class="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
            <div>
              <div class="text-neutral-500 dark:text-neutral-400">Created</div>
              <div class="text-neutral-900 dark:text-neutral-200">
                {{ selectedItem.data.metadata.createdAt }}
              </div>
            </div>

            <div>
              <div class="text-neutral-500 dark:text-neutral-400">{{ endedLabel }}</div>
              <div class="text-neutral-900 dark:text-neutral-200">
                {{ selectedItem.data.metadata.endedAt }}
              </div>
            </div>

            <div>
              <div class="text-neutral-500 dark:text-neutral-400">Cycle Time</div>
              <div class="text-neutral-900 dark:text-neutral-200 font-medium">
                {{ selectedItem.data.cycleTime.toFixed(1) }} {{ timeUnit }}
              </div>
            </div>

            <div v-if="selectedItem.data.metadata.projectName">
              <div class="text-neutral-500 dark:text-neutral-400">Project</div>
              <div class="text-neutral-900 dark:text-neutral-200">
                {{ selectedItem.data.metadata.projectName }}
              </div>
            </div>

            <slot name="facts" :metadata="selectedItem.data.metadata" />
          </div>

          <slot name="below" :metadata="selectedItem.data.metadata" />

          <a
            v-if="selectedItem.data.metadata.url"
            :href="selectedItem.data.metadata.url"
            target="_blank"
            rel="noopener noreferrer"
            class="mt-4 inline-flex items-center px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md text-sm transition-colors"
          >
            View in GitLab
            <svg aria-hidden="true" class="w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
              />
            </svg>
          </a>
        </div>
      </template>

      <template v-else>
        <div class="bg-white dark:bg-neutral-950 rounded-lg shadow-sm p-4">
          <div class="mb-4">
            <div class="text-neutral-500 dark:text-neutral-400">Date</div>
            <div class="text-xl font-medium text-neutral-900 dark:text-neutral-200">
              {{ selectedItem.data.date.toLocaleDateString() }}
            </div>
          </div>

          <div class="mb-6">
            <div class="text-neutral-500 dark:text-neutral-400">7-day Average</div>
            <div class="text-2xl font-bold text-neutral-900 dark:text-neutral-200">
              {{ selectedItem.data.average.toFixed(1) }} {{ timeUnit }}
            </div>
          </div>

          <div class="space-y-2">
            <h5 class="font-medium text-neutral-700 dark:text-neutral-300">{{ averagedHeading }}</h5>
            <div class="grid gap-2 max-h-60 overflow-y-auto">
              <div
                v-for="(item, index) in selectedItem.data.items"
                :key="index"
                class="bg-white dark:bg-neutral-800 p-3 rounded-lg"
                :class="{
                  'cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-700': item.metadata.url,
                }"
              >
                <div class="flex items-center justify-between">
                  <div class="flex-1 min-w-0">
                    <a
                      v-if="item.metadata.url"
                      :href="item.metadata.url"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="font-medium text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 truncate block"
                    >
                      {{ item.metadata.title }}
                      <span class="inline-block ml-1">
                        <svg
                          aria-hidden="true"
                          class="w-3 h-3 inline"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                          />
                        </svg>
                      </span>
                    </a>
                    <div v-else class="font-medium text-neutral-900 dark:text-neutral-200 truncate">
                      {{ item.metadata.title }}
                    </div>
                    <div class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                      {{ item.metadata.createdAt }} - {{ item.metadata.endedAt }}
                    </div>
                  </div>
                  <div class="text-sm text-neutral-500 dark:text-neutral-400 ml-4">
                    {{ item.cycleTime.toFixed(1) }} {{ timeUnit }}
                  </div>
                </div>
                <div class="flex gap-2 mt-2">
                  <span
                    v-if="item.metadata.projectName"
                    class="text-xs px-2 py-1 bg-neutral-200 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 rounded-full"
                  >
                    {{ item.metadata.projectName }}
                  </span>
                  <slot name="chips" :metadata="item.metadata" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <div v-if="!unavailable" class="text-sm text-neutral-600 dark:text-neutral-400 mt-4 flex flex-col gap-2">
      <p>
        This chart shows the cycle time (time from creation to closure) for {{ kind }}. Each point represents an
        individual item, while the line shows the 7-day moving average.
      </p>
      <p v-if="shortestCycleTimeItem">
        The shortest cycle time was
        <span class="font-bold">
          {{
            shortestCycleTimeItem.cycleTime < 1
              ? 'less than 1 day'
              : `${shortestCycleTimeItem.cycleTime.toFixed(1)} ${timeUnit}`
          }}
        </span>
        for
        <a
          v-if="shortestCycleTimeItem.metadata.url"
          :href="shortestCycleTimeItem.metadata.url"
          target="_blank"
          rel="noopener noreferrer"
          class="text-blue-500 hover:text-blue-600"
        >
          {{ shortestCycleTimeItem.metadata.title }}
        </a>
        <span v-else>{{ shortestCycleTimeItem.metadata.title }}</span>
      </p>
      <p v-if="longestCycleTimeItem">
        The longest cycle time was
        <span class="font-bold"> {{ longestCycleTime.toFixed(1) }} {{ timeUnit }} </span>
        for
        <a
          v-if="longestCycleTimeItem.metadata.url"
          :href="longestCycleTimeItem.metadata.url"
          target="_blank"
          rel="noopener noreferrer"
          class="text-blue-500 hover:text-blue-600"
        >
          {{ longestCycleTimeItem.metadata.title }}
        </a>
        <span v-else>{{ longestCycleTimeItem.metadata.title }}</span>
      </p>
    </div>
  </div>
</template>
