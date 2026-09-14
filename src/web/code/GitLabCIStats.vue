<script setup lang="ts">
import { computed, ref } from 'vue';
import CountUp from '../components/countup/countup.vue';
import UserTitle from '../components/UserTitle.vue';
import { percentageOf } from '../figures/percentage';
import { itemised, type MergeRequestBuckets, population } from '../projections/population';
import { ciTotals, type PipelineRecord } from './ciStats';
import { type ProjectPathRecord, projectFilterOptions } from './projectFilter';

/** Every figure here is a pipeline aggregate, which a private record carries; the path is not. */
type CIMergeRequests = MergeRequestBuckets<PipelineRecord & ProjectPathRecord, PipelineRecord>;

const props = defineProps<{
  assignedMRs: CIMergeRequests;
  authoredMRs: CIMergeRequests;
  reviewedMRs: CIMergeRequests;
  currentUser: string;
  instanceUrl: string;
}>();

const selectedType = ref<'authored' | 'reviewed' | 'assigned'>('authored');
const includePrivate = ref(false);
const selectedProject = ref<string>('all');

const hasPrivateMRs = computed(
  () =>
    props.assignedMRs.privateMergeRequests.length > 0 ||
    props.authoredMRs.privateMergeRequests.length > 0 ||
    props.reviewedMRs.privateMergeRequests.length > 0,
);

const projectOptions = computed(() =>
  projectFilterOptions(itemised(props.assignedMRs), itemised(props.authoredMRs), itemised(props.reviewedMRs)),
);

const currentStats = computed(() => {
  const statsMap = {
    assigned: props.assignedMRs,
    reviewed: props.reviewedMRs,
    authored: props.authoredMRs,
  };
  return statsMap[selectedType.value];
});

const mergeRequests = computed(() => {
  const stats = currentStats.value;
  // A private record carries no project path, so narrowing to one project narrows to the itemised
  // bucket whatever the control says. Every figure below is a pipeline aggregate, which a private
  // record does carry, so the control moves them all when no project is selected.
  if (selectedProject.value !== 'all') {
    return itemised(stats).filter((mr) => mr.projectFullPath === selectedProject.value);
  }

  return includePrivate.value ? population(stats) : itemised(stats);
});

const ciStats = computed(() => ciTotals(mergeRequests.value));

const formatDuration = (seconds: number): string => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
};

/** `WAITING_FOR_RESOURCE` as a person would read it. The published value is GitLab's own enum. */
const statusLabel = (status: string): string => {
  const words = status.replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
</script>

<template>
  <div class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="flex flex-col gap-4 mb-6">
      <UserTitle :current-user="props.currentUser" title="CI/CD Impact" :instance-url="props.instanceUrl" />
      <div class="flex flex-wrap gap-4 items-center">
        <!-- Project Filter -->
        <select
          v-model="selectedProject"
          class="bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg px-3 py-2 text-sm min-w-[150px] max-w-[300px] flex-shrink border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
        >
          <option v-for="option in projectOptions" :key="option" :value="option">
            {{ option === 'all' ? 'All Projects' : option }}
          </option>
        </select>

        <!-- MR Type Tabs -->
        <div class="flex rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1">
          <button
            v-for="type in ['authored', 'reviewed', 'assigned']"
            :key="type"
            :class="[
              'px-4 py-2 text-sm font-medium rounded-md transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              selectedType === type
                ? 'bg-blue-500 text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="selectedType = type as 'authored' | 'reviewed' | 'assigned'"
          >
            {{ type.charAt(0).toUpperCase() + type.slice(1) }}
          </button>
        </div>

        <!-- Privacy Toggle -->
        <div v-if="hasPrivateMRs" class="flex items-center">
          <label class="relative inline-flex items-center cursor-pointer">
            <input v-model="includePrivate" type="checkbox" class="sr-only peer" />
            <div
              class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
            ></div>
            <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300 whitespace-nowrap"
              >Include Private</span
            >
          </label>
        </div>
      </div>
    </div>

    <!-- Stats Grid -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
      <div
        class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
      >
        <h3 class="text-sm text-neutral-600 dark:text-neutral-400">Total Pipelines</h3>
        <p class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center">
          <CountUp :end-val="ciStats.totalPipelines" :duration="1" />
        </p>
        <p class="text-sm text-neutral-600 dark:text-neutral-400">
          Avg. Duration: {{ formatDuration(ciStats.averagePipelineDuration) }}
        </p>
      </div>
      <div
        class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
      >
        <h3 class="text-sm text-neutral-600 dark:text-neutral-400">Total Jobs</h3>
        <p class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center">
          <CountUp :end-val="ciStats.totalJobs" :duration="1" />
        </p>
        <p class="text-sm text-neutral-600 dark:text-neutral-400">
          <CountUp :end-val="ciStats.totalFailedJobs" :duration="1" /> failed
        </p>
      </div>
      <div
        class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
      >
        <h3 class="text-sm text-neutral-600 dark:text-neutral-400">Success Rate</h3>
        <p class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center">
          <CountUp :end-val="ciStats.successRate" :duration="1" :decimal-places="1" />
          <span class="ml-1">%</span>
        </p>
        <p class="text-sm text-neutral-600 dark:text-neutral-400">Share of all pipelines that passed</p>
      </div>
    </div>

    <!-- Details Grid -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-8">
      <div
        class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-md transition-all duration-200"
      >
        <h3 class="text-sm text-neutral-600 dark:text-neutral-400 mb-4">Pipeline Status Distribution</h3>
        <div class="space-y-2">
          <div
            v-for="(count, status) in ciStats.pipelineStatusCounts"
            :key="status"
            class="flex items-center justify-between"
          >
            <span class="text-sm text-neutral-700 dark:text-neutral-300">{{ statusLabel(status) }}</span>
            <div class="flex items-center gap-2">
              <div class="w-32 bg-neutral-200 dark:bg-neutral-600 rounded-full h-2">
                <div
                  class="h-2 rounded-full"
                  :class="{
                    'bg-green-500': status === 'SUCCESS',
                    'bg-red-500': status === 'FAILED',
                    'bg-yellow-500': status === 'SKIPPED',
                    'bg-blue-500': status === 'MANUAL',
                    'bg-neutral-500': status === 'CANCELED',
                    'bg-indigo-500': status === 'RUNNING',
                  }"
                  :style="`width: ${percentageOf(count, ciStats.totalPipelines)}%`"
                ></div>
              </div>
              <span class="text-sm text-neutral-700 dark:text-neutral-300 flex items-center">
                <CountUp :end-val="count" :duration="2" />
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- Total Pipeline Duration Card -->
      <div
        class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-md transition-all duration-200"
      >
        <h3 class="text-sm text-neutral-600 dark:text-neutral-400 mb-4">Total Pipeline Duration</h3>
        <div class="text-center">
          <div class="inline-flex items-center justify-center w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900 mb-4">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              class="h-5 w-5 text-blue-600 dark:text-blue-300"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <p class="text-3xl font-bold text-blue-600 dark:text-blue-400">
            {{ formatDuration(ciStats.totalPipelineDurationSeconds) }}
          </p>
          <p class="text-sm text-neutral-600 dark:text-neutral-400 mt-2">Total time spent in pipelines</p>
        </div>
      </div>
    </div>
  </div>
</template>
