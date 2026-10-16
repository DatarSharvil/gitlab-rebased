<script setup lang="ts">
import { computed } from 'vue';
import { useShowing } from '../components/composables/useShowing';
import CountUp from '../components/countup/CountUp.vue';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import RebasedIcon from '../components/rebased/RebasedIcon.vue';
import RebasedToggle from '../components/rebased/RebasedToggle.vue';
import RebasedUserTitle from '../components/rebased/RebasedUserTitle.vue';
import { percentageOf } from '../figures/percentage';
import { itemised, type MergeRequestBuckets } from '../projections/population';
import { ciTotals, type PipelineRecord } from './ciStats';
import { EVERY_PROJECT, type ProjectPathRecord, projectFilterOptions } from './projectFilter';
import RoleProjectFilter from './RoleProjectFilter.vue';
import { useRoleAndProject } from './useRoleAndProject';

type CIMergeRequests = MergeRequestBuckets<PipelineRecord & ProjectPathRecord, PipelineRecord>;

const props = defineProps<{
  assignedMRs: CIMergeRequests;
  authoredMRs: CIMergeRequests;
  reviewedMRs: CIMergeRequests;
  currentUser: string;
  instanceUrl: string;
}>();

const showing = useShowing();
const { includePrivate } = showing;

const byRole = computed(() => ({
  assigned: props.assignedMRs,
  reviewed: props.reviewedMRs,
  authored: props.authoredMRs,
}));

const {
  role,
  project,
  mergeRequests: inChosenProject,
} = useRoleAndProject(() => ({
  assigned: itemised(byRole.value.assigned),
  reviewed: itemised(byRole.value.reviewed),
  authored: itemised(byRole.value.authored),
}));

const projectOptions = computed(() =>
  projectFilterOptions(itemised(props.assignedMRs), itemised(props.authoredMRs), itemised(props.reviewedMRs)),
);

const currentStats = computed(() => byRole.value[role.value]);

const aProjectChosen = computed(() => project.value !== EVERY_PROJECT);

const hasPrivateMRs = computed(() => !aProjectChosen.value && showing.offered(currentStats.value));

const mergeRequests = computed(() => (aProjectChosen.value ? inChosenProject.value : showing.of(currentStats.value)));

const ciStats = computed(() => ciTotals(mergeRequests.value));

const formatDuration = (seconds: number): string => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
};

// `WAITING_FOR_RESOURCE` as a person would read it; the published value is GitLab's own enum.
const statusLabel = (status: string): string => {
  const words = status.replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
</script>

<template>
  <RebasedCard>
    <div class="gl-flex gl-flex-col gl-gap-5 gl-mb-6">
      <RebasedUserTitle :current-user="props.currentUser" title="CI/CD Impact" :instance-url="props.instanceUrl" />
      <div class="gl-flex gl-flex-wrap gl-gap-5 gl-items-center">
        <RoleProjectFilter v-model:role="role" v-model:project="project" :project-options="projectOptions" />

        <RebasedToggle v-if="hasPrivateMRs" v-model="includePrivate" label="Include Private" />
      </div>
    </div>

    <div class="gl-grid gl-grid-cols-1 sm:gl-grid-cols-2 lg:gl-grid-cols-3 gl-gap-5 gl-mb-7">
      <RebasedCard variant="subtle" class="gl-text-center">
        <p class="gl-text-base gl-leading-20 gl-text-subtle">Total Pipelines</p>
        <p
          class="gl-mt-3 gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong gl-flex gl-justify-center gl-items-center"
        >
          <CountUp :end-val="ciStats.totalPipelines" :duration="1" />
        </p>
        <p class="gl-text-base gl-leading-20 gl-text-subtle">
          Avg. Duration: {{ formatDuration(ciStats.averagePipelineDuration) }}
        </p>
      </RebasedCard>
      <RebasedCard variant="subtle" class="gl-text-center">
        <p class="gl-text-base gl-leading-20 gl-text-subtle">Total Jobs</p>
        <p
          class="gl-mt-3 gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong gl-flex gl-justify-center gl-items-center"
        >
          <CountUp :end-val="ciStats.totalJobs" :duration="1" />
        </p>
        <p class="gl-text-base gl-leading-20 gl-text-subtle">
          <CountUp :end-val="ciStats.totalFailedJobs" :duration="1" /> failed
        </p>
      </RebasedCard>
      <RebasedCard variant="subtle" class="gl-text-center">
        <p class="gl-text-base gl-leading-20 gl-text-subtle">Success Rate</p>
        <p
          class="gl-mt-3 gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong gl-flex gl-justify-center gl-items-center"
        >
          <CountUp :end-val="ciStats.successRate" :duration="1" :decimal-places="1" />
          <span class="gl-ml-2">%</span>
        </p>
        <p class="gl-text-base gl-leading-20 gl-text-subtle">Share of all pipelines that passed</p>
      </RebasedCard>
    </div>

    <div class="gl-grid gl-grid-cols-1 lg:gl-grid-cols-2 gl-gap-5 gl-mb-7">
      <RebasedCard variant="subtle">
        <p class="gl-text-base gl-leading-20 gl-text-subtle gl-mb-5">Pipeline Status Distribution</p>
        <div class="gl-space-y-3">
          <div
            v-for="(count, status) in ciStats.pipelineStatusCounts"
            :key="status"
            class="gl-flex gl-items-center gl-justify-between"
          >
            <span class="gl-text-base gl-leading-20 gl-text-default">{{ statusLabel(status) }}</span>
            <div class="gl-flex gl-items-center gl-gap-3">
              <div class="gl-w-15 gl-bg-strong gl-rounded-full gl-h-3">
                <div
                  class="gl-h-3 gl-rounded-full"
                  :class="{
                    'bg-(--gl-status-success-icon-color)': status === 'SUCCESS',
                    'bg-(--gl-status-danger-icon-color)': status === 'FAILED',
                    'bg-(--gl-status-warning-icon-color)': status === 'SKIPPED',
                    'bg-(--gl-status-info-icon-color)': status === 'MANUAL' || status === 'RUNNING',
                    'bg-(--gl-status-neutral-icon-color)': status === 'CANCELED',
                  }"
                  :style="`width: ${percentageOf(count, ciStats.totalPipelines)}%`"
                ></div>
              </div>
              <span class="gl-text-base gl-leading-20 gl-text-default gl-flex gl-items-center">
                <CountUp :end-val="count" :duration="2" />
              </span>
            </div>
          </div>
        </div>
      </RebasedCard>

      <RebasedCard variant="subtle">
        <p class="gl-text-base gl-leading-20 gl-text-subtle gl-mb-5">Total Pipeline Duration</p>
        <div class="gl-text-center">
          <div
            class="gl-inline-flex gl-items-center gl-justify-center gl-w-8 gl-h-8 gl-rounded-full gl-bg-feedback-info gl-mb-5"
          >
            <RebasedIcon name="clock" class="gl-text-feedback-info" />
          </div>
          <p class="gl-text-size-h-display gl-leading-36 gl-font-bold gl-text-feedback-info">
            {{ formatDuration(ciStats.totalPipelineDurationSeconds) }}
          </p>
          <p class="gl-text-base gl-leading-20 gl-text-subtle gl-mt-3">Total time spent in pipelines</p>
        </div>
      </RebasedCard>
    </div>
  </RebasedCard>
</template>
