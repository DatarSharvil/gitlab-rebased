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
import { useChartColors, useChartTheme } from '../components/composables/useChartColors';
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

const colors = useChartColors();
const theme = useChartTheme();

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
  colors,
  chart,
});
</script>

<template>
  <div class="gl-p-5 gl-bg-default gl-rounded-xl gl-border-1 gl-border-default">
    <div class="gl-flex gl-flex-col gl-gap-5 gl-mb-6">
      <slot name="title" />
      <div class="gl-flex gl-flex-wrap gl-gap-5">
        <SegmentedControl v-model="kind" :options="kinds" />
        <SegmentedControl v-model="timeUnit" :options="UNITS" />
        <ToggleSwitch v-model="showDataLabels" label="Show Labels" />
        <ToggleSwitch v-if="offered" v-model="includePrivate" label="Include Private" />
      </div>
    </div>

    <CapabilityNotice v-if="unavailable" :capability="unavailable" class="gl-h-48" />
    <div v-else class="gl-h-48">
      <VChart
        ref="chart"
        :theme="theme"
        :option="chartOption"
        autoresize
        class="gl-w-full gl-h-full"
        @click="selectPoint"
      />
    </div>

    <div v-if="selectedItem && !unavailable" class="gl-mt-6 gl-border-t-1 gl-border-default gl-pt-6">
      <div class="gl-flex gl-justify-between gl-items-center gl-mb-5">
        <h3 class="gl-heading-4 gl-mb-0">
          {{ selectedItem.type === 'individual' ? `${noun} Details` : '7-day Average Details' }}
        </h3>
        <button
          type="button"
          class="gl-inline-flex gl-items-center gl-justify-center gl-h-7 gl-w-7 gl-text-subtle hover:gl-text-default gl-rounded-full hover:bg-(--gl-action-neutral-background-color-hover) gl-transition-colors"
          @click="selectedItem = null"
        >
          <svg class="gl-w-5 gl-h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <title>Clear selection</title>
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <template v-if="selectedItem.type === 'individual'">
        <div class="gl-bg-default gl-rounded-lg gl-shadow-sm gl-p-5">
          <div class="gl-flex gl-items-center gl-gap-3 gl-mb-5">
            <h4 class="gl-heading-5 gl-mb-0">
              {{ selectedItem.data.metadata.title }}
            </h4>
            <span
              class="gl-px-3 gl-py-2 gl-rounded-full gl-text-sm gl-leading-16"
              :class="
                ['closed', 'merged'].includes(selectedItem.data.metadata.state)
                  ? 'gl-bg-status-success gl-text-status-success'
                  : 'gl-bg-status-info gl-text-status-info'
              "
            >
              {{ selectedItem.data.metadata.state }}
            </span>
          </div>

          <div class="gl-grid gl-grid-cols-2 md:gl-grid-cols-3 gl-gap-5 gl-text-base gl-leading-20">
            <div>
              <div class="gl-text-subtle">Created</div>
              <div class="gl-text-default">
                {{ selectedItem.data.metadata.createdAt }}
              </div>
            </div>

            <div>
              <div class="gl-text-subtle">{{ endedLabel }}</div>
              <div class="gl-text-default">
                {{ selectedItem.data.metadata.endedAt }}
              </div>
            </div>

            <div>
              <div class="gl-text-subtle">Cycle Time</div>
              <div class="gl-text-default gl-font-semibold">
                {{ selectedItem.data.cycleTime.toFixed(1) }} {{ timeUnit }}
              </div>
            </div>

            <div v-if="selectedItem.data.metadata.projectName">
              <div class="gl-text-subtle">Project</div>
              <div class="gl-text-default">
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
            class="gl-mt-5 gl-inline-flex gl-items-center gl-h-7 gl-px-4 bg-(--gl-button-confirm-primary-background-color-default) hover:bg-(--gl-button-confirm-primary-background-color-hover) text-(--gl-button-confirm-primary-foreground-color-default) gl-rounded-md gl-text-base gl-leading-20 gl-transition-colors"
          >
            View in GitLab
            <svg aria-hidden="true" class="gl-w-5 gl-h-5 gl-ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
        <div class="gl-bg-default gl-rounded-lg gl-shadow-sm gl-p-5">
          <div class="gl-mb-5">
            <div class="gl-text-subtle">Date</div>
            <div class="gl-text-size-h2 gl-leading-28 gl-font-semibold gl-text-default">
              {{ selectedItem.data.date.toLocaleDateString() }}
            </div>
          </div>

          <div class="gl-mb-6">
            <div class="gl-text-subtle">7-day Average</div>
            <div class="gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-default">
              {{ selectedItem.data.average.toFixed(1) }} {{ timeUnit }}
            </div>
          </div>

          <div class="gl-space-y-3">
            <h5 class="gl-heading-6 gl-mb-0">{{ averagedHeading }}</h5>
            <div class="gl-grid gl-gap-3 gl-max-h-30 gl-overflow-y-auto">
              <div
                v-for="(item, index) in selectedItem.data.items"
                :key="index"
                class="gl-bg-section gl-p-4 gl-rounded-lg"
                :class="{
                  'gl-cursor-pointer hover:bg-(--gl-action-neutral-background-color-hover)': item.metadata.url,
                }"
              >
                <div class="gl-flex gl-items-center gl-justify-between">
                  <div class="gl-flex-1 gl-min-w-0">
                    <a
                      v-if="item.metadata.url"
                      :href="item.metadata.url"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="gl-font-semibold gl-text-link gl-truncate gl-block"
                    >
                      {{ item.metadata.title }}
                      <span class="gl-inline-block gl-ml-2">
                        <svg
                          aria-hidden="true"
                          class="gl-w-4 gl-h-4 gl-inline"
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
                    <div v-else class="gl-font-semibold gl-text-default gl-truncate">
                      {{ item.metadata.title }}
                    </div>
                    <div class="gl-mt-2 gl-text-sm gl-leading-16 gl-text-subtle">
                      {{ item.metadata.createdAt }} - {{ item.metadata.endedAt }}
                    </div>
                  </div>
                  <div class="gl-text-base gl-leading-20 gl-text-subtle gl-ml-5">
                    {{ item.cycleTime.toFixed(1) }} {{ timeUnit }}
                  </div>
                </div>
                <div class="gl-flex gl-gap-3 gl-mt-3">
                  <span
                    v-if="item.metadata.projectName"
                    class="gl-text-sm gl-leading-16 gl-px-3 gl-py-2 gl-bg-status-neutral gl-text-default gl-rounded-full"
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

    <div v-if="!unavailable" class="gl-text-base gl-leading-20 gl-text-subtle gl-mt-5 gl-flex gl-flex-col gl-gap-3">
      <p>
        This chart shows the cycle time (time from creation to closure) for {{ kind }}. Each point represents an
        individual item, while the line shows the 7-day moving average.
      </p>
      <p v-if="shortestCycleTimeItem">
        The shortest cycle time was
        <span class="gl-font-bold">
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
          class="gl-text-link"
        >
          {{ shortestCycleTimeItem.metadata.title }}
        </a>
        <span v-else>{{ shortestCycleTimeItem.metadata.title }}</span>
      </p>
      <p v-if="longestCycleTimeItem">
        The longest cycle time was
        <span class="gl-font-bold"> {{ longestCycleTime.toFixed(1) }} {{ timeUnit }} </span>
        for
        <a
          v-if="longestCycleTimeItem.metadata.url"
          :href="longestCycleTimeItem.metadata.url"
          target="_blank"
          rel="noopener noreferrer"
          class="gl-text-link"
        >
          {{ longestCycleTimeItem.metadata.title }}
        </a>
        <span v-else>{{ longestCycleTimeItem.metadata.title }}</span>
      </p>
    </div>
  </div>
</template>
