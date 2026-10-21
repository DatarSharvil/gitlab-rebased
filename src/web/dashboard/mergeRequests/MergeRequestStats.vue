<script setup lang="ts">
import { computed, ref } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import CountUp from '../../components/countup/CountUp.vue';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import RebasedFormSelect from '../../components/rebased/RebasedFormSelect.vue';
import RebasedProgressBar from '../../components/rebased/RebasedProgressBar.vue';
import RebasedSegmentedControl from '../../components/rebased/RebasedSegmentedControl.vue';
import RebasedStat from '../../components/rebased/RebasedStat.vue';
import RebasedToggle from '../../components/rebased/RebasedToggle.vue';
import { statGridClasses } from '../../components/rebased/stat';
import { pluralize } from '../../components/utils';
import { mean, median, storedDurationsInHours } from '../../figures/mergeRequestDurations';
import type { MergeRequestBuckets } from '../../projections/population';
import { BY_MONTH_OR_MILESTONE } from '../filterChoices';
import MergeRequestList from '../MergeRequestList.vue';
import { useRecordFilter } from '../useRecordFilter';
import {
  byProject,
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
  assignedMergeRequests: MergeRequests;
  authoredMergeRequests: MergeRequests;
  reviewedMergeRequests: MergeRequests;
  capabilities: RunCapabilities;
}>();

const TIME_METRICS = [
  { value: 'median', text: 'Median' },
  { value: 'average', text: 'Average' },
] as const;

const timeMetric = ref<'median' | 'average'>('median');
const isMRItemOpen = ref<boolean>(false);

const handleMRItemOpen = (open: boolean) => {
  isMRItemOpen.value = open;
};

const {
  role,
  roleOptions,
  groupBy,
  groupByOptions,
  show,
  showOptions,
  includePrivate,
  withheld,
  records: mergeRequests,
} = useRecordFilter({
  byRole: () => ({
    authored: props.authoredMergeRequests,
    reviewed: props.reviewedMergeRequests,
    assigned: props.assignedMergeRequests,
  }),
  grouping: { offered: () => BY_MONTH_OR_MILESTONE, options: filterOptions, matching: matchingFilter },
});

const durations = computed(() => storedDurationsInHours(mergeRequests.value));

const stats = computed(() => ({
  ...mergeRequestTotals(mergeRequests.value),
  timeToMerge: timeMetric.value === 'median' ? median(durations.value) : mean(durations.value),
}));

const projectMergeRequests = computed(() => byProject(mergeRequests.value));

const privateSummary = computed(() => summarisePrivate(mergeRequests.value));
</script>

<template>
  <RebasedCard title="Merge requests" class="gl-flex gl-flex-col">
    <template #filters>
      <RebasedSegmentedControl
        v-model="role"
        :options="roleOptions"
        look="joined"
        class="gl-w-full sm:gl-w-auto gl-overflow-x-auto"
      />

      <div class="gl-flex gl-flex-wrap gl-gap-3 gl-w-full sm:gl-w-auto">
        <RebasedFormSelect
          v-model="groupBy"
          label="Group by"
          :options="groupByOptions"
          class="gl-flex-1 sm:gl-flex-none gl-min-w-13"
        />
        <RebasedFormSelect
          v-model="show"
          label="Show"
          :options="showOptions"
          class="gl-flex-1 sm:gl-flex-none gl-min-w-15"
        />
      </div>

      <RebasedToggle v-if="withheld" v-model="includePrivate" label="Include private" class="gl-w-full sm:gl-w-auto" />
    </template>

    <div :class="[statGridClasses(4), 'gl-mb-5']">
      <RebasedStat :title="`Total ${role}`" :value="stats.totalReviews" count-up />
      <RebasedStat
        title="Time to merge"
        :value="durations.length ? stats.timeToMerge : 'N/A'"
        :unit="durations.length ? 'hrs' : undefined"
        :decimal-places="1"
        count-up
      >
        <RebasedSegmentedControl
          v-model="timeMetric"
          :options="TIME_METRICS"
          look="compact"
          class="gl-justify-center gl-mt-3"
        />
      </RebasedStat>
      <RebasedStat title="Total commits" :value="stats.totalCommits" count-up />
      <RebasedStat title="Projects" :value="stats.projectCount" count-up />
    </div>

    <RebasedCard variant="subtle" class="gl-mb-5">
      <p class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-mb-5">Code changes</p>
      <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
      <div v-else class="gl-flex gl-items-center gl-gap-5">
        <div class="gl-flex-1">
          <div class="gl-flex gl-justify-between gl-text-base gl-leading-20 gl-mb-3">
            <span class="gl-font-semibold gl-text-success">Added</span>
            <span class="gl-text-success gl-flex gl-items-center gl-font-monospace">
              +<CountUp :end-val="stats.totalAdditions" :duration="2" />
            </span>
          </div>
          <RebasedProgressBar :value="stats.additionShare" label="Added" />
        </div>
        <div class="gl-flex-1">
          <div class="gl-flex gl-justify-between gl-text-base gl-leading-20 gl-mb-3">
            <span class="gl-font-semibold gl-text-danger">Deleted</span>
            <span class="gl-text-danger gl-flex gl-items-center gl-font-monospace">
              -<CountUp :end-val="stats.totalDeletions" :duration="2" />
            </span>
          </div>
          <RebasedProgressBar :value="stats.deletionShare" variant="danger" label="Deleted" />
        </div>
      </div>
    </RebasedCard>

    <div class="gl-flex-1 gl-overflow-hidden">
      <div class="gl-flex gl-flex-col gl-gap-5">
        <p class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle">Projects</p>
      </div>
      <div
        :class="{
          'gl-overflow-y-auto': true,
          'gl-space-y-2': true,
          'gl-max-h-30': !isMRItemOpen,
          'gl-max-h-80 sm:gl-max-h-48': isMRItemOpen,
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

        <div v-if="privateSummary.count > 0" class="gl-border-1 gl-border-default gl-rounded-lg">
          <div class="gl-flex gl-items-center gl-justify-between gl-p-3 gl-text-base gl-leading-20">
            <div class="gl-flex gl-items-center gl-min-w-0">
              <span class="gl-font-semibold gl-text-strong gl-truncate">
                {{ privateSummary.projectCount }} private
                {{ privateSummary.projectCount === 1 ? 'project' : 'projects' }}
              </span>
              <span class="gl-ml-3 gl-text-subtle gl-flex-shrink-0">
                ({{ pluralize(privateSummary.count, 'merge request') }})
              </span>
            </div>
          </div>
          <div class="gl-px-3 gl-pb-3 gl-text-sm gl-leading-16 gl-text-subtle">
            <template v-if="capabilities.diffStats"
              >{{ privateSummary.linesChanged.toLocaleString() }} lines changed ·
            </template>
            {{ privateSummary.commits.toLocaleString() }} commits
          </div>
        </div>
      </div>
    </div>
  </RebasedCard>
</template>
