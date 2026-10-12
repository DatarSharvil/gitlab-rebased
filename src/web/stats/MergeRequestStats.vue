<script setup lang="ts">
import { computed, ref } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../components/CapabilityNotice.vue';
import { useIsMobile } from '../components/composables/useIsMobile';
import { useShowing } from '../components/composables/useShowing';
import CountUp from '../components/countup/CountUp.vue';
import MergeRequestList from '../components/MergeRequestList.vue';
import SegmentedControl from '../components/SegmentedControl.vue';
import ToggleSwitch from '../components/ToggleSwitch.vue';
import UserTitle from '../components/UserTitle.vue';
import { mean, median, storedDurationsInHours } from '../figures/mergeRequestDurations';
import type { MergeRequestBuckets } from '../projections/population';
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

const TIME_METRICS = [
  { value: 'median', label: 'Median' },
  { value: 'average', label: 'Average' },
] as const;

const ROLES = [
  { value: 'authored', label: 'Authored' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'reviewed', label: 'Reviewed' },
] as const;

const selectedType = ref<MRType>('authored');
const timeMetric = ref<'median' | 'average'>('median');
const filterType = ref<FilterType>('month');
const selectedFilter = ref<string>('');
const isMRItemOpen = ref<boolean>(false);
const isMobile = useIsMobile();

const handleMRItemOpen = (open: boolean) => {
  isMRItemOpen.value = open;
};

const showing = useShowing();
const { includePrivate } = showing;

const currentStats = computed(() => {
  const statsMap = {
    assigned: props.assignedMergeRequests,
    reviewed: props.reviewedMergeRequests,
    authored: props.authoredMergeRequests,
  };
  return statsMap[selectedType.value];
});

const hasPrivateMRs = computed(() => showing.offered(currentStats.value));

const shown = computed(() => showing.of(currentStats.value));

const mergeRequests = computed(() => matchingFilter(shown.value, filterType.value, selectedFilter.value));

const options = computed(() => filterOptions(shown.value, filterType.value));

const durations = computed(() => storedDurationsInHours(mergeRequests.value));

const stats = computed(() => ({
  ...mergeRequestTotals(mergeRequests.value),
  timeToMerge: timeMetric.value === 'median' ? median(durations.value) : mean(durations.value),
}));

const projectMergeRequests = computed(() => byProject(mergeRequests.value));

const privateSummary = computed(() => summarisePrivate(mergeRequests.value));
</script>

<template>
  <div class="gl-card gl-p-6 gl-bg-default gl-rounded-xl gl-border gl-border-default gl-flex gl-flex-col">
    <div class="gl-flex gl-flex-col gl-gap-5">
      <UserTitle title="Merge Requests" :instance-url="props.instanceUrl" :current-user="props.currentUser" />
      <div class="gl-flex gl-flex-col sm:gl-flex-row gl-flex-wrap gl-gap-4 gl-items-start sm:gl-items-center">
        <SegmentedControl
          v-model="selectedType"
          :options="ROLES"
          look="joined"
          class="gl-w-full sm:gl-w-auto gl-overflow-x-auto"
        />

        <div class="gl-flex gl-flex-wrap gl-gap-3 gl-w-full sm:gl-w-auto">
          <select
            v-model="filterType"
            class="gl-bg-strong gl-text-default gl-rounded-lg gl-px-4 gl-py-3 gl-text-base gl-leading-20 gl-flex-1 sm:gl-flex-none gl-min-w-[100px] gl-border-0 focus:gl-outline-none focus-visible:gl-focus gl-transition-all gl-duration-medium"
          >
            <option value="month">Month</option>
            <option value="milestone">Milestone</option>
          </select>
          <select
            v-model="selectedFilter"
            class="gl-bg-strong gl-text-default gl-rounded-lg gl-px-4 gl-py-3 gl-text-base gl-leading-20 gl-flex-1 sm:gl-flex-none gl-min-w-[120px] gl-border-0 focus:gl-outline-none focus-visible:gl-focus gl-transition-all gl-duration-medium"
          >
            <option value="">All</option>
            <option v-for="option in options" :key="option" :value="option">
              {{ option }}
            </option>
          </select>
        </div>

        <ToggleSwitch
          v-if="hasPrivateMRs"
          v-model="includePrivate"
          label="Include Private"
          class="gl-w-full sm:gl-w-auto"
        />
      </div>
    </div>

    <div class="gl-grid gl-grid-cols-2 sm:gl-grid-cols-2 md:gl-grid-cols-4 gl-gap-5 gl-my-6">
      <div
        class="stat-card gl-p-5 gl-bg-default gl-rounded-lg gl-text-center gl-border gl-border-default hover:gl-border-strong hover:gl-shadow-lg hover:-gl-translate-y-2 gl-transition-all gl-duration-[300ms]"
      >
        <h3 class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-uppercase gl-tracking-wide">
          Total {{ selectedType.charAt(0).toUpperCase() + selectedType.slice(1) }}
        </h3>
        <p
          class="gl-mt-3 gl-text-[1.5rem] gl-leading-32 gl-font-[700] gl-text-strong gl-flex gl-justify-center gl-items-center"
        >
          <CountUp :end-val="stats.totalReviews" :duration="1" />
        </p>
      </div>
      <div
        class="stat-card gl-p-5 gl-bg-default gl-rounded-lg gl-border gl-border-default hover:gl-border-strong hover:gl-shadow-lg hover:-gl-translate-y-2 gl-transition-all gl-duration-[300ms]"
      >
        <div class="gl-flex gl-justify-center gl-items-center gl-mb-3">
          <h3 class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-uppercase gl-tracking-wide">
            Time to Merge
          </h3>
        </div>
        <p
          class="gl-text-[1.5rem] gl-leading-32 gl-font-[700] gl-text-strong gl-text-center gl-flex gl-justify-center gl-items-center"
        >
          <template v-if="durations.length">
            <CountUp :end-val="stats.timeToMerge" :duration="1" :decimal-places="1" />
            <span class="gl-ml-2 gl-text-base gl-leading-20 gl-font-normal gl-text-subtle">hrs</span>
          </template>
          <span v-else class="gl-text-subtle">N/A</span>
        </p>
        <SegmentedControl
          v-model="timeMetric"
          :options="TIME_METRICS"
          look="compact"
          class="gl-justify-center gl-mt-3"
        />
      </div>
      <div
        class="stat-card gl-p-5 gl-bg-default gl-rounded-lg gl-text-center gl-border gl-border-default hover:gl-border-strong hover:gl-shadow-lg hover:-gl-translate-y-2 gl-transition-all gl-duration-[300ms]"
      >
        <h3 class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-uppercase gl-tracking-wide">
          Total Commits
        </h3>
        <p
          class="gl-mt-3 gl-text-[1.5rem] gl-leading-32 gl-font-[700] gl-text-strong gl-flex gl-justify-center gl-items-center"
        >
          <CountUp :end-val="stats.totalCommits" :duration="1" />
        </p>
      </div>
      <div
        class="stat-card gl-p-5 gl-bg-default gl-rounded-lg gl-text-center gl-border gl-border-default hover:gl-border-strong hover:gl-shadow-lg hover:-gl-translate-y-2 gl-transition-all gl-duration-[300ms]"
      >
        <h3 class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-uppercase gl-tracking-wide">Projects</h3>
        <p
          class="gl-mt-3 gl-text-[1.5rem] gl-leading-32 gl-font-[700] gl-text-strong gl-flex gl-justify-center gl-items-center"
        >
          <CountUp :end-val="stats.projectCount" :duration="1" />
        </p>
      </div>
    </div>

    <div class="gl-p-5 gl-bg-default gl-rounded-lg gl-mb-6 gl-border gl-border-default">
      <h3 class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-uppercase gl-tracking-wide gl-mb-5">
        Code Changes
      </h3>
      <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
      <div v-else class="gl-flex gl-items-center gl-gap-6">
        <div class="gl-flex-1">
          <div class="gl-flex gl-justify-between gl-text-base gl-leading-20 gl-mb-3">
            <span class="gl-font-semibold gl-text-success">Added</span>
            <span class="gl-text-success gl-flex gl-items-center gl-font-monospace">
              +<CountUp :end-val="stats.totalAdditions" :duration="2" />
            </span>
          </div>
          <div class="gl-w-full gl-bg-strong gl-rounded-full gl-h-3">
            <div
              class="gl-bg-green-500 gl-h-3 gl-rounded-full gl-transition-all gl-duration-[500ms]"
              :style="`width: ${stats.additionShare}%`"
            ></div>
          </div>
        </div>
        <div class="gl-flex-1">
          <div class="gl-flex gl-justify-between gl-text-base gl-leading-20 gl-mb-3">
            <span class="gl-font-semibold gl-text-danger">Deleted</span>
            <span class="gl-text-danger gl-flex gl-items-center gl-font-monospace">
              -<CountUp :end-val="stats.totalDeletions" :duration="2" />
            </span>
          </div>
          <div class="gl-w-full gl-bg-strong gl-rounded-full gl-h-3">
            <div
              class="gl-bg-red-500 gl-h-3 gl-rounded-full gl-transition-all gl-duration-[500ms]"
              :style="`width: ${stats.deletionShare}%`"
            ></div>
          </div>
        </div>
      </div>
    </div>

    <div class="gl-flex-1 gl-overflow-hidden">
      <div class="gl-flex gl-flex-col gl-gap-5">
        <h3 class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-uppercase gl-tracking-wide">Projects</h3>
      </div>
      <div
        :class="{
          'gl-overflow-y-auto': true,
          'gl-rounded-lg': true,
          'gl-max-h-[15rem]': !isMRItemOpen,
          'gl-max-h-[25rem]': isMRItemOpen && !isMobile,
          'gl-max-h-[40rem]': isMRItemOpen && isMobile,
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

        <div v-if="privateSummary.count > 0" class="gl-border gl-border-default">
          <div class="gl-flex gl-items-center gl-justify-between gl-p-3 sm:gl-p-4 gl-bg-default gl-rounded-base">
            <div class="gl-flex gl-items-center gl-min-w-0">
              <span
                class="gl-font-[700] gl-text-strong gl-truncate gl-text-base gl-leading-20 sm:gl-text-lg sm:gl-leading-24"
              >
                {{ privateSummary.projectCount }} private
                {{ privateSummary.projectCount === 1 ? 'project' : 'projects' }}
              </span>
              <span
                class="gl-ml-3 gl-text-subtle gl-shrink-0 gl-text-sm gl-leading-16 sm:gl-text-base sm:gl-leading-20"
              >
                ({{ privateSummary.count }} MRs)
              </span>
            </div>
          </div>
          <div class="gl-p-3 sm:gl-p-4 gl-text-sm gl-leading-16 sm:gl-text-base sm:gl-leading-20 gl-text-subtle">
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
