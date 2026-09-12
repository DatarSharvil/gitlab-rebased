<script setup lang="ts">
import { computed, ref } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../components/CapabilityNotice.vue';
import { useIsMobile } from '../components/composables/useIsMobile';
import CountUp from '../components/countup/countup.vue';
import MergeRequestList from '../components/MergeRequestList.vue';
import UserTitle from '../components/UserTitle.vue';
import { mean, median, storedDurationsInHours } from '../figures/mergeRequestDurations';
import { itemised, type MergeRequestBuckets, population } from '../projections/population';
import {
  byProject,
  type FilterType,
  filterOptions,
  matchingFilter,
  mergeRequestTotals,
  type PrivateStatsMergeRequest,
  type PublicStatsMergeRequest,
  privateSummary as summarisePrivate,
} from './mergeRequestStats';

type MergeRequests = MergeRequestBuckets<PublicStatsMergeRequest, PrivateStatsMergeRequest>;

const props = defineProps<{
  instanceUrl: string;
  currentUser: string;
  assignedMergeRequests: MergeRequests;
  authoredMergeRequests: MergeRequests;
  reviewedMergeRequests: MergeRequests;
  capabilities: RunCapabilities;
}>();

type MRType = 'assigned' | 'reviewed' | 'authored';

const selectedType = ref<MRType>('authored');
const includePrivate = ref(false);
const timeMetric = ref<'median' | 'average'>('median');
const filterType = ref<FilterType>('month');
const selectedFilter = ref<string>('');
const isMRItemOpen = ref<boolean>(false);
const isMobile = useIsMobile();

const handleMRItemOpen = (open: boolean) => {
  isMRItemOpen.value = open;
};

const hasPrivateMRs = computed(() => {
  return (
    props.assignedMergeRequests.privateMergeRequests.length > 0 ||
    props.reviewedMergeRequests.privateMergeRequests.length > 0 ||
    props.authoredMergeRequests.privateMergeRequests.length > 0
  );
});

const currentStats = computed(() => {
  const statsMap = {
    assigned: props.assignedMergeRequests,
    reviewed: props.reviewedMergeRequests,
    authored: props.authoredMergeRequests,
  };
  return statsMap[selectedType.value];
});

const mergeRequests = computed(() =>
  matchingFilter(
    includePrivate.value ? population(currentStats.value) : itemised(currentStats.value),
    filterType.value,
    selectedFilter.value,
  ),
);

// The options are offered over the whole population whatever the include-private control says, so
// picking a month does not depend on the order the reader touched the two controls in.
const options = computed(() => filterOptions(population(currentStats.value), filterType.value));

// Kept out of `stats` so that the metric buttons, which only `stats` reads, do not re-sort the list.
const durations = computed(() => storedDurationsInHours(mergeRequests.value));

const stats = computed(() => ({
  ...mergeRequestTotals(mergeRequests.value),
  timeToMerge: timeMetric.value === 'median' ? median(durations.value) : mean(durations.value),
}));

const projectMergeRequests = computed(() => byProject(mergeRequests.value));

const privateSummary = computed(() => summarisePrivate(mergeRequests.value));
</script>

<template>
  <div
    class="gl-card p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 flex flex-col"
  >
    <div class="flex flex-col gap-4">
      <UserTitle title="Merge Requests" :instance-url="props.instanceUrl" :current-user="props.currentUser" />
      <div class="flex flex-col sm:flex-row flex-wrap gap-3 items-start sm:items-center">
        <!-- MR Type Tabs -->
        <div class="flex rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1 w-full sm:w-auto overflow-x-auto">
          <button
            v-for="type in ['authored', 'assigned', 'reviewed']"
            :key="type"
            :class="[
              'px-4 py-2 text-sm font-medium rounded-md transition-all duration-200 whitespace-nowrap flex-1 sm:flex-auto focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              selectedType === type
                ? 'bg-blue-500 text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="selectedType = type as MRType"
          >
            {{ type.charAt(0).toUpperCase() + type.slice(1) }}
          </button>
        </div>

        <!-- Filter Controls -->
        <div class="flex flex-wrap gap-2 w-full sm:w-auto">
          <select
            v-model="filterType"
            class="bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg px-3 py-2 text-sm flex-1 sm:flex-none min-w-[100px] border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
          >
            <option value="month">Month</option>
            <option value="milestone">Milestone</option>
          </select>
          <select
            v-model="selectedFilter"
            class="bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg px-3 py-2 text-sm flex-1 sm:flex-none min-w-[120px] border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
          >
            <option value="">All</option>
            <option v-for="option in options" :key="option" :value="option">
              {{ option }}
            </option>
          </select>
        </div>

        <!-- Privacy Toggle -->
        <div v-if="hasPrivateMRs" class="flex items-center w-full sm:w-auto">
          <label class="relative inline-flex items-center cursor-pointer">
            <input v-model="includePrivate" type="checkbox" class="sr-only peer" />
            <div
              class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
            ></div>
            <span class="ms-3 text-sm font-medium text-neutral-700 dark:text-neutral-300 whitespace-nowrap"
              >Include Private</span
            >
          </label>
        </div>
      </div>
    </div>

    <!-- Stats Grid -->
    <div class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-4 my-6">
      <div
        class="stat-card p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
      >
        <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">
          Total {{ selectedType.charAt(0).toUpperCase() + selectedType.slice(1) }}
        </h3>
        <p class="mt-2 text-2xl font-bold text-neutral-900 dark:text-white flex justify-center items-center">
          <CountUp :end-val="stats.totalReviews" :duration="1" />
        </p>
      </div>
      <div
        class="stat-card p-4 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
      >
        <div class="flex justify-center items-center mb-2">
          <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">
            Time to Merge
          </h3>
        </div>
        <!-- A selection whose records all have a span the rule withholds leaves no figure to take a
             median of, and `median` answers an empty list with zero. Zero is a time to merge some
             record really achieved, so the card says it has none rather than quoting one. -->
        <p class="text-2xl font-bold text-neutral-900 dark:text-white text-center flex justify-center items-center">
          <template v-if="durations.length">
            <CountUp :end-val="stats.timeToMerge" :duration="1" :decimal-places="1" />
            <span class="ml-1 text-sm font-normal text-neutral-500">hrs</span>
          </template>
          <span v-else class="text-neutral-500">N/A</span>
        </p>
        <div class="flex justify-center mt-2 gap-1">
          <button
            v-for="metric in ['median', 'average']"
            :key="metric"
            :class="[
              'px-2 py-1 text-xs font-medium rounded-md transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              timeMetric === metric
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-300 dark:hover:bg-neutral-700',
            ]"
            @click="timeMetric = metric as 'median' | 'average'"
          >
            {{ metric.charAt(0).toUpperCase() + metric.slice(1) }}
          </button>
        </div>
      </div>
      <div
        class="stat-card p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
      >
        <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">
          Total Commits
        </h3>
        <p class="mt-2 text-2xl font-bold text-neutral-900 dark:text-white flex justify-center items-center">
          <CountUp :end-val="stats.totalCommits" :duration="1" />
        </p>
      </div>
      <div
        class="stat-card p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
      >
        <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">Projects</h3>
        <p class="mt-2 text-2xl font-bold text-neutral-900 dark:text-white flex justify-center items-center">
          <CountUp :end-val="stats.projectCount" :duration="1" />
        </p>
      </div>
    </div>

    <!-- Code Changes -->
    <div class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg mb-6 border border-neutral-200 dark:border-neutral-800">
      <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide mb-4">
        Code Changes
      </h3>
      <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
      <div v-else class="flex items-center gap-6">
        <div class="flex-1">
          <div class="flex justify-between text-sm mb-2">
            <span class="font-medium text-green-600 dark:text-green-400">Added</span>
            <span class="text-green-600 dark:text-green-400 flex items-center font-mono">
              +<CountUp :end-val="stats.totalAdditions" :duration="2" />
            </span>
          </div>
          <div class="w-full bg-neutral-200 dark:bg-neutral-800 rounded-full h-2">
            <div
              class="bg-green-500 h-2 rounded-full transition-all duration-500"
              :style="`width: ${(stats.totalAdditions / (stats.totalAdditions + stats.totalDeletions)) * 100}%`"
            ></div>
          </div>
        </div>
        <div class="flex-1">
          <div class="flex justify-between text-sm mb-2">
            <span class="font-medium text-red-600 dark:text-red-400">Deleted</span>
            <span class="text-red-600 dark:text-red-400 flex items-center font-mono">
              -<CountUp :end-val="stats.totalDeletions" :duration="2" />
            </span>
          </div>
          <div class="w-full bg-neutral-200 dark:bg-neutral-800 rounded-full h-2">
            <div
              class="bg-red-500 h-2 rounded-full transition-all duration-500"
              :style="`width: ${(stats.totalDeletions / (stats.totalAdditions + stats.totalDeletions)) * 100}%`"
            ></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Projects List -->
    <div class="flex-1 overflow-hidden">
      <div class="flex flex-col gap-4">
        <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">Projects</h3>
      </div>
      <div
        :class="{
          'overflow-y-auto': true,
          'rounded-lg': true,
          'max-h-[15rem]': !isMRItemOpen,
          'max-h-[25rem]': isMRItemOpen && !isMobile,
          'max-h-[40rem]': isMRItemOpen && isMobile,
        }"
      >
        <div v-for="[projectId, mrs] in projectMergeRequests" :key="projectId">
          <MergeRequestList
            :title="mrs[0].projectName"
            :instance-url="props.instanceUrl"
            :merge-requests="mrs"
            :capabilities="capabilities"
            @toggle="handleMRItemOpen"
          />
        </div>

        <div v-if="privateSummary.count > 0" class="border border-neutral-200 dark:border-neutral-800">
          <div class="flex items-center justify-between p-2 sm:p-3 bg-white dark:bg-neutral-900/50 rounded">
            <div class="flex items-center min-w-0">
              <span class="font-bold dark:text-white truncate text-sm sm:text-base">
                {{ privateSummary.projectCount }} private
                {{ privateSummary.projectCount === 1 ? 'project' : 'projects' }}
              </span>
              <span class="ml-2 text-neutral-600 dark:text-neutral-400 flex-shrink-0 text-xs sm:text-sm">
                ({{ privateSummary.count }} MRs)
              </span>
            </div>
          </div>
          <div class="p-2 sm:p-3 text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
            <template v-if="capabilities.diffStats"
              >{{ privateSummary.linesChanged.toLocaleString() }} lines changed ·
            </template>
            {{ privateSummary.commits.toLocaleString() }} commits
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.gl-card {
  animation: fadeIn 0.3s ease-out;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.stat-card {
  transition: all 0.2s ease;
}

.stat-card:hover {
  transform: translateY(-2px);
}
</style>
