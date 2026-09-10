<script setup lang="ts">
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
import type { mergeRequestsSchema } from '../../node/merge_request/merge_request_etl';
import { itemised, population } from '../../utils/population';
import { useDarkMode } from '../composables/useDarkMode';
import { type CycleTimePoint, type CycleTimeUnit, cycleTimeIn, type PixelReader, useCycleTimeChart } from './cycleTime';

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

const isDark = useDarkMode();

type MergeRequests = z.infer<typeof mergeRequestsSchema>;

const props = defineProps<{
  instanceUrl: string;
  assignedMergeRequests: MergeRequests;
  authoredMergeRequests: MergeRequests;
  reviewedMergeRequests: MergeRequests;
}>();

const itemType = ref<'reviewed' | 'authored' | 'assigned'>('authored');
const includePrivate = ref(false);

const currentMergeRequests = computed(
  () =>
    ({
      reviewed: props.reviewedMergeRequests,
      authored: props.authoredMergeRequests,
      assigned: props.assignedMergeRequests,
    })[itemType.value],
);

const hasPrivateItems = computed(() => currentMergeRequests.value.privateMergeRequests.length > 0);

type ItemMetadata = {
  id: string;
  title: string;
  url?: string;
  createdAt: string;
  mergedAt: string;
  state: string;
  isPrivate: boolean;
  projectName?: string;
  authorUsername?: string;
  reviewerUsernames?: string[];
  labels?: string[] | null;
};

const chart = useTemplateRef<PixelReader>('chart');

const collect = (unit: CycleTimeUnit): CycleTimePoint<ItemMetadata>[] => {
  const items = includePrivate.value ? population(currentMergeRequests.value) : itemised(currentMergeRequests.value);

  return items
    .flatMap((item) => {
      const cycleTime = cycleTimeIn(unit, item.createdAt, item.mergedAt);
      // A zero span is a record created and merged in the same instant, which plots on the axis
      // and tells the reader nothing.
      if (!cycleTime) {
        return [];
      }

      return [
        {
          date: new Date(item.mergedAt ?? ''),
          cycleTime,
          metadata: {
            id: item.mrId,
            title: item.private ? 'Private MR' : item.title,
            url: item.private ? undefined : item.webUrl,
            createdAt: new Date(item.createdAt).toLocaleDateString(),
            mergedAt: new Date(item.mergedAt ?? '').toLocaleDateString(),
            state: 'merged',
            isPrivate: item.private,
            ...(item.private
              ? {}
              : {
                  projectName: item.projectName,
                  authorUsername: item.authorUsername,
                  reviewerUsernames: item.reviewerUsernames,
                  labels: item.labels,
                }),
          },
        },
      ];
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());
};

const { timeUnit, showDataLabels, selectedItem, selectPoint, chartOption, longestCycleTime, longestCycleTimeItem } =
  useCycleTimeChart({
    collect,
    chrome: { palette: ['#8B5CF6', '#F97316'], dateAxisName: 'Merged Date', individualSeriesName: 'Individual MRs' },
    isDark,
    chart,
  });
</script>

<template>
  <div class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="flex flex-col gap-4 mb-6">
      <h2 class="text-2xl font-bold text-neutral-900 dark:text-white">Merge Request Cycle Time Analysis</h2>
      <div class="flex flex-wrap gap-4">
        <!-- Item Type Toggle -->
        <div class="flex gap-2">
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              itemType === 'authored'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="itemType = 'authored'"
          >
            Authored
          </button>
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              itemType === 'assigned'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="itemType = 'assigned'"
          >
            Assigned
          </button>
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              itemType === 'reviewed'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="itemType = 'reviewed'"
          >
            Reviewed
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
              class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 dark:peer-focus:ring-purple-800 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-purple-600"
            ></div>
            <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300">Show Labels</span>
          </label>
        </div>

        <!-- Privacy Toggle -->
        <div v-if="hasPrivateItems" class="flex items-center">
          <label class="relative inline-flex items-center cursor-pointer">
            <input v-model="includePrivate" type="checkbox" class="sr-only peer" />
            <div
              class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 dark:peer-focus:ring-purple-800 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-purple-600"
            ></div>
            <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300">Include Private</span>
          </label>
        </div>
      </div>
    </div>

    <div class="h-[400px]">
      <VChart ref="chart" :option="chartOption" autoresize class="w-full h-full" @click="selectPoint" />
    </div>

    <!-- Selected Item Details -->
    <div v-if="selectedItem" class="mt-6 border-t border-neutral-200 dark:border-neutral-800 pt-6">
      <div class="flex justify-between items-center mb-4">
        <h3 class="text-lg font-semibold text-neutral-900 dark:text-white">
          {{ selectedItem.type === 'individual' ? 'Merge Request Details' : '7-day Average Details' }}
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
            <span class="px-2 py-1 rounded-full text-xs bg-green-100 text-green-800"> merged </span>
          </div>

          <div class="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
            <div>
              <div class="text-neutral-500 dark:text-neutral-400">Created</div>
              <div class="text-neutral-900 dark:text-neutral-200">
                {{ selectedItem.data.metadata.createdAt }}
              </div>
            </div>

            <div>
              <div class="text-neutral-500 dark:text-neutral-400">Merged</div>
              <div class="text-neutral-900 dark:text-neutral-200">
                {{ selectedItem.data.metadata.mergedAt }}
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

            <div v-if="selectedItem.data.metadata.authorUsername">
              <div class="text-neutral-500 dark:text-neutral-400">Author</div>
              <div class="text-neutral-900 dark:text-neutral-200">
                <a
                  :href="`${instanceUrl}/${selectedItem.data.metadata.authorUsername}`"
                  target="_blank"
                  class="text-purple-600 hover:text-purple-800 dark:text-purple-400 dark:hover:text-purple-300"
                >
                  @{{ selectedItem.data.metadata.authorUsername }}
                </a>
              </div>
            </div>
          </div>

          <div v-if="selectedItem.data.metadata.labels && selectedItem.data.metadata.labels.length > 0" class="mt-4">
            <div class="text-neutral-500 dark:text-neutral-400 mb-2">Labels</div>
            <div class="flex flex-wrap gap-2">
              <span
                v-for="label in selectedItem.data.metadata.labels"
                :key="label"
                class="px-2 py-1 text-xs bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-200 rounded-full"
              >
                {{ label }}
              </span>
            </div>
          </div>

          <div
            v-if="
              selectedItem.data.metadata.reviewerUsernames && selectedItem.data.metadata.reviewerUsernames.length > 0
            "
            class="mt-4"
          >
            <div class="text-neutral-500 dark:text-neutral-400 mb-2">Reviewers</div>
            <div class="flex flex-wrap gap-2">
              <a
                v-for="username in selectedItem.data.metadata.reviewerUsernames"
                :key="username"
                :href="`${instanceUrl}/${username}`"
                target="_blank"
                class="px-2 py-1 text-xs bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200 rounded-full hover:bg-purple-200 dark:hover:bg-purple-800 transition-colors"
              >
                @{{ username }}
              </a>
            </div>
          </div>

          <a
            v-if="selectedItem.data.metadata.url"
            :href="selectedItem.data.metadata.url"
            target="_blank"
            class="mt-4 inline-flex items-center px-4 py-2 bg-purple-500 hover:bg-purple-600 text-white rounded-md text-sm transition-colors"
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
            <h5 class="font-medium text-neutral-700 dark:text-neutral-300">Merge requests in average:</h5>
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
                      class="font-medium text-purple-600 hover:text-purple-800 dark:text-purple-400 dark:hover:text-purple-300 truncate block"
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
                      {{ item.metadata.createdAt }} -
                      {{ item.metadata.mergedAt }}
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
                    v-if="item.metadata.authorUsername"
                    class="text-xs px-2 py-1 bg-neutral-200 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 rounded-full"
                  >
                    @{{ item.metadata.authorUsername }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <div class="text-sm text-neutral-600 dark:text-neutral-400 mt-4 flex flex-col gap-2">
      <p>
        This chart shows the cycle time (time from creation to closure) for
        {{ itemType }}. Each point represents an individual item, while the line shows the 7-day moving average.
      </p>
      <p>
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
