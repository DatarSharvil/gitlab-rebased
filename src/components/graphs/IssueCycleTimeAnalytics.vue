<script setup lang="ts">
import type { EChartsOption } from 'echarts';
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
import { computed, ref, useTemplateRef } from 'vue';
import VChart from 'vue-echarts';
import type { z } from 'zod';
import type { epicsSchema } from '../../node/epics/epics_etl';
import type { issuesSchema } from '../../node/issues/issue_etl';
import type { RunCapabilities } from '../../shared/capabilities';
import { itemised, population } from '../../utils/population';
import CapabilityNotice from '../CapabilityNotice.vue';
import { useDarkMode } from '../composables/useDarkMode';
import { averageCycleTimeTooltip, cycleTimeTooltip } from '../tooltip';
import UserTitle from '../UserTitle.vue';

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

type ChartPointParams = { seriesIndex: number; dataIndex: number; event: { offsetX: number; offsetY: number } };

const isDark = useDarkMode();

type Issues = z.infer<typeof issuesSchema>;
type Epics = z.infer<typeof epicsSchema>;
type PublicIssue = Issues['publicIssues'][number];
type PrivateIssue = Issues['privateIssues'][number];
type PublicEpic = Epics['publicEpics'][number];
type PrivateEpic = Epics['privateEpics'][number];

const props = defineProps<{
  instanceUrl: string;
  currentUser: string;
  issues: Issues;
  epics: Epics;
  capabilities: RunCapabilities;
}>();

const epicsUnavailable = computed(() => itemType.value === 'epics' && !props.capabilities.epics);

const itemType = ref<'issues' | 'epics'>('issues');
const includePrivate = ref(false);
const showDataLabels = ref(false);
const timeUnit = ref<'days' | 'weeks' | 'months'>('days');

const hasPrivateItems = computed(() => {
  if (itemType.value === 'issues') {
    return props.issues.privateIssues.length > 0;
  }
  return props.epics.privateEpics.length > 0;
});

const calculateCycleTime = (createdAt: string, closedAt: string | null) => {
  if (!closedAt) return null;
  const created = new Date(createdAt);
  const closed = new Date(closedAt);
  const diffTime = Math.abs(closed.getTime() - created.getTime());

  switch (timeUnit.value) {
    case 'days':
      return diffTime / (1000 * 60 * 60 * 24);
    case 'weeks':
      return diffTime / (1000 * 60 * 60 * 24 * 7);
    case 'months':
      return diffTime / (1000 * 60 * 60 * 24 * 30);
  }
};

const processedData = computed(() => {
  // `family` is a union of the two, and inference cannot see through one into a bucket pair, so
  // the two record types are named here rather than deduced.
  const family = itemType.value === 'issues' ? props.issues : props.epics;
  const items = includePrivate.value
    ? population<PublicIssue | PublicEpic, PrivateIssue | PrivateEpic>(family)
    : itemised<PublicIssue | PublicEpic, PrivateIssue | PrivateEpic>(family);

  const closedItems = items
    .filter((item) => item.closedAt && calculateCycleTime(item.createdAt, item.closedAt))
    .map((item) => {
      const cycleTime = calculateCycleTime(item.createdAt, item.closedAt) || 0;

      const dataPoint: DataPoint = {
        date: new Date(item.closedAt || ''),
        cycleTime,
        metadata: {
          id: 'id' in item ? item.id : item.issueId,
          title: item.private ? 'Private Item' : item.title,
          url: item.private ? undefined : item.webUrl,
          createdAt: new Date(item.createdAt).toLocaleDateString(),
          closedAt: new Date(item.closedAt || '').toLocaleDateString(),
          state: item.state,
          isPrivate: item.private,
          ...('hasEpic' in item
            ? {
                weight: item.weight,
                projectName: item.private ? undefined : item.projectName,
                hasEpic: item.hasEpic,
              }
            : {}),
        },
      };
      return dataPoint;
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  const movingAverageWindow = 7;
  const movingAverages = closedItems.map((_, index) => {
    const start = Math.max(0, index - movingAverageWindow + 1);
    const window = closedItems.slice(start, index + 1);
    const average = window.reduce((sum, item) => sum + item.cycleTime, 0) / window.length;
    return {
      date: closedItems[index].date,
      cycleTime: average,
      items: window,
    };
  });

  return {
    individual: closedItems,
    movingAverage: movingAverages,
  };
});

type ItemMetadata = {
  id: string;
  title: string;
  url?: string;
  createdAt: string;
  closedAt: string;
  state: string;
  isPrivate: boolean;
  weight?: number | null;
  projectName?: string;
  hasEpic?: boolean;
};

type DataPoint = {
  date: Date;
  cycleTime: number;
  metadata: ItemMetadata;
};

type SelectedIndividualItem = {
  type: 'individual';
  data: DataPoint;
  seriesIndex: number;
  dataPointIndex: number;
};

type SelectedAverageItem = {
  type: 'average';
  data: {
    date: Date;
    average: number;
    items: DataPoint[];
  };
  seriesIndex: number;
  dataPointIndex: number;
};

type SelectedItem = SelectedIndividualItem | SelectedAverageItem;

const selectedItem = ref<SelectedItem | null>(null);

const chart = useTemplateRef('chart');

// A click on the line itself carries no index, so resolve the nearest point from where it landed.
// The two series are built from the same array, so one index addresses both.
const indexFromPixel = (event?: { offsetX: number; offsetY: number }) => {
  if (!event || !chart.value) return undefined;
  const [time] = chart.value.convertFromPixel({ seriesIndex: 0 }, [event.offsetX, event.offsetY]);
  const points = processedData.value.individual;
  if (!points.length) return undefined;
  return points.reduce(
    (nearest, point, index) =>
      Math.abs(point.date.getTime() - time) < Math.abs(points[nearest].date.getTime() - time) ? index : nearest,
    0,
  );
};

const selectPoint = ({ seriesIndex, dataIndex, event }: Partial<ChartPointParams>) => {
  if (seriesIndex === undefined) return;
  // A click on the line reports no index at all; treat any non-index the same way.
  if (dataIndex === undefined || dataIndex < 0) dataIndex = indexFromPixel(event);
  if (dataIndex === undefined) return;

  if (seriesIndex === 0) {
    selectedItem.value = {
      type: 'individual',
      data: processedData.value.individual[dataIndex],
      seriesIndex,
      dataPointIndex: dataIndex,
    };
    return;
  }

  const averagePoint = processedData.value.movingAverage[dataIndex];
  selectedItem.value = {
    type: 'average',
    data: {
      date: averagePoint.date,
      average: averagePoint.cycleTime,
      items: averagePoint.items,
    },
    seriesIndex,
    dataPointIndex: dataIndex,
  };
};

const foreColor = computed(() => (isDark.value ? '#e5e7eb' : '#1f2937'));

const chartOption = computed<EChartsOption>(() => ({
  color: ['#3B82F6', '#10B981'],
  textStyle: { color: foreColor.value },
  toolbox: {
    feature: {
      dataZoom: { yAxisIndex: 'none' },
      restore: {},
      saveAsImage: {},
    },
    iconStyle: { borderColor: foreColor.value },
  },
  dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 32 }],
  tooltip: {
    trigger: 'item',
    backgroundColor: 'transparent',
    borderWidth: 0,
    padding: 0,
    formatter: (params) => {
      const { seriesIndex, dataIndex } = Array.isArray(params) ? params[0] : params;
      if (seriesIndex === 0) {
        const point = processedData.value.individual[dataIndex];
        return cycleTimeTooltip({
          title: point.metadata.title,
          cycleTime: point.cycleTime,
          timeUnit: timeUnit.value,
          isDark: isDark.value,
        });
      }

      const point = processedData.value.movingAverage[dataIndex];
      return averageCycleTimeTooltip({
        average: point.cycleTime,
        timeUnit: timeUnit.value,
        isDark: isDark.value,
      });
    },
  },
  legend: { bottom: 0, textStyle: { color: foreColor.value } },
  grid: { left: 50, right: '4%', bottom: '20%', top: '8%', containLabel: true },
  xAxis: {
    type: 'time',
    name: 'Closed Date',
    nameLocation: 'middle',
    nameGap: 28,
    axisLabel: { color: foreColor.value },
  },
  yAxis: {
    type: 'value',
    name: `Cycle Time (${timeUnit.value})`,
    nameLocation: 'middle',
    nameGap: 40,
    axisLabel: { color: foreColor.value },
  },
  series: [
    {
      name: 'Individual Items',
      type: 'scatter',
      z: 3,
      data: processedData.value.individual.map((item) => [item.date.getTime(), Number(item.cycleTime.toFixed(1))]),
      label: { show: showDataLabels.value, position: 'top', color: foreColor.value },
    },
    {
      name: '7-day Moving Average',
      type: 'line',
      showSymbol: false,
      // Not `triggerLineEvent`, which is the same switch under the name echarts deprecated;
      // without one of them the line has no symbols to hit-test and a click on it raises nothing.
      triggerEvent: 'line',
      data: processedData.value.movingAverage.map((item) => [item.date.getTime(), Number(item.cycleTime.toFixed(1))]),
      label: { show: showDataLabels.value, position: 'top', color: foreColor.value },
    },
  ],
}));

const longestCycleTime = computed(() => {
  return processedData.value.individual.reduce((max, item) => Math.max(max, item.cycleTime), 0);
});

const longestCycleTimeItem = computed(() => {
  return processedData.value.individual.find((item) => item.cycleTime === longestCycleTime.value);
});

const shortestCycleTimeItem = computed(() => {
  // sort() mutates, and this array is shared with every other computed reading processedData.
  return [...processedData.value.individual].sort((a, b) => a.cycleTime - b.cycleTime)[0];
});
</script>

<template>
  <div class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="flex flex-col gap-4 mb-6">
      <UserTitle
        :title="`${itemType === 'issues' ? 'Issue' : 'Epic'} Cycle Time`"
        :current-user="currentUser"
        :instance-url="instanceUrl"
      />
      <div class="flex flex-wrap gap-4">
        <!-- Item Type Toggle -->
        <div class="flex gap-2">
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              itemType === 'issues'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="itemType = 'issues'"
          >
            Issues
          </button>
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              itemType === 'epics'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="itemType = 'epics'"
          >
            Epics
          </button>
        </div>

        <!-- Time Unit Toggle -->
        <div class="flex gap-2">
          <button
            v-for="unit in ['days', 'weeks', 'months'] as const"
            :key="unit"
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              timeUnit === unit
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="timeUnit = unit"
          >
            {{ unit.charAt(0).toUpperCase() + unit.slice(1) }}
          </button>
        </div>

        <!-- Data Labels Toggle -->
        <div class="flex items-center">
          <label class="relative inline-flex items-center cursor-pointer">
            <input v-model="showDataLabels" type="checkbox" class="sr-only peer" />
            <div
              class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
            ></div>
            <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300">Show Labels</span>
          </label>
        </div>

        <!-- Privacy Toggle -->
        <div v-if="hasPrivateItems" class="flex items-center">
          <label class="relative inline-flex items-center cursor-pointer">
            <input v-model="includePrivate" type="checkbox" class="sr-only peer" />
            <div
              class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
            ></div>
            <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300">Include Private</span>
          </label>
        </div>
      </div>
    </div>

    <CapabilityNotice v-if="epicsUnavailable" capability="epics" class="h-[400px]" />
    <div v-else class="h-[400px]">
      <VChart ref="chart" :option="chartOption" autoresize class="w-full h-full" @click="selectPoint" />
    </div>

    <!-- Selected Item Details -->
    <div v-if="selectedItem && !epicsUnavailable" class="mt-6 border-t border-neutral-200 dark:border-neutral-800 pt-6">
      <div class="flex justify-between items-center mb-4">
        <h3 class="text-lg font-semibold text-neutral-900 dark:text-white">
          {{ selectedItem.type === 'individual' ? 'Item Details' : '7-day Average Details' }}
        </h3>
        <button
          class="p-1 text-neutral-400 hover:text-neutral-600 dark:text-neutral-500 dark:hover:text-neutral-300 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          @click="selectedItem = null"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <!-- Individual Item View -->
      <template v-if="selectedItem.type === 'individual'">
        <div class="bg-white dark:bg-neutral-950 rounded-lg shadow-sm p-4">
          <div class="flex items-center gap-2 mb-4">
            <h4 class="text-lg font-medium text-neutral-900 dark:text-white">
              {{ selectedItem.data.metadata.title }}
            </h4>
            <span
              class="px-2 py-1 rounded-full text-xs"
              :class="
                selectedItem.data.metadata.state === 'closed'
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
              <div class="text-neutral-500 dark:text-neutral-400">Closed</div>
              <div class="text-neutral-900 dark:text-neutral-200">
                {{ selectedItem.data.metadata.closedAt }}
              </div>
            </div>

            <div>
              <div class="text-neutral-500 dark:text-neutral-400">Cycle Time</div>
              <div class="text-neutral-900 dark:text-neutral-200 font-medium">
                {{ selectedItem.data.cycleTime.toFixed(1) }} {{ timeUnit }}
              </div>
            </div>

            <div v-if="selectedItem.data.metadata.weight !== undefined && selectedItem.data.metadata.weight !== null">
              <div class="text-neutral-500 dark:text-neutral-400">Weight</div>
              <div class="text-neutral-900 dark:text-neutral-200">
                {{ selectedItem.data.metadata.weight }}
              </div>
            </div>

            <div v-if="selectedItem.data.metadata.projectName">
              <div class="text-neutral-500 dark:text-neutral-400">Project</div>
              <div class="text-neutral-900 dark:text-neutral-200">
                {{ selectedItem.data.metadata.projectName }}
              </div>
            </div>

            <div v-if="capabilities.epics && selectedItem.data.metadata.hasEpic !== undefined">
              <div class="text-neutral-500 dark:text-neutral-400">Epic</div>
              <div class="text-neutral-900 dark:text-neutral-200">
                {{ selectedItem.data.metadata.hasEpic ? 'Yes' : 'No' }}
              </div>
            </div>
          </div>

          <a
            v-if="selectedItem.data.metadata.url"
            :href="selectedItem.data.metadata.url"
            target="_blank"
            class="mt-4 inline-flex items-center px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md text-sm transition-colors"
          >
            View in GitLab
            <svg class="w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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

      <!-- Average View -->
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
            <h5 class="font-medium text-neutral-700 dark:text-neutral-300">Items in average:</h5>
            <div class="grid gap-2 max-h-60 overflow-y-auto">
              <div
                v-for="item in selectedItem.data.items"
                :key="item.metadata.id"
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
                      class="font-medium text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 truncate block"
                    >
                      {{ item.metadata.title }}
                      <span class="inline-block ml-1">
                        <svg class="w-3 h-3 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
                      {{ item.metadata.createdAt }} - {{ item.metadata.closedAt }}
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
                  <span
                    v-if="item.metadata.weight"
                    class="text-xs px-2 py-1 bg-neutral-200 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 rounded-full"
                  >
                    Weight: {{ item.metadata.weight }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <div v-if="!epicsUnavailable" class="text-sm text-neutral-600 dark:text-neutral-400 mt-4 flex flex-col gap-2">
      <p>
        This chart shows the cycle time (time from creation to closure) for {{ itemType }}. Each point represents an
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
          v-if="shortestCycleTimeItem?.metadata.url"
          :href="shortestCycleTimeItem.metadata.url"
          target="_blank"
          class="text-blue-500 hover:text-blue-600"
        >
          {{ shortestCycleTimeItem.metadata.title }}
        </a>
        <span v-else>{{ shortestCycleTimeItem?.metadata.title }}</span>
      </p>
      <p v-if="longestCycleTimeItem">
        The longest cycle time was
        <span class="font-bold"> {{ longestCycleTime.toFixed(1) }} {{ timeUnit }} </span>
        for
        <a
          v-if="longestCycleTimeItem?.metadata.url"
          :href="longestCycleTimeItem.metadata.url"
          target="_blank"
          class="text-blue-500 hover:text-blue-600"
        >
          {{ longestCycleTimeItem.metadata.title }}
        </a>
        <span v-else>{{ longestCycleTimeItem?.metadata.title }}</span>
      </p>
    </div>
  </div>
</template>
