<script setup lang="ts">
import { computed } from 'vue';
import CountUp from '../../components/countup/CountUp.vue';
import { formatFigure } from '../../components/figureFormat';
import {
  PROGRESS_ROW,
  PROGRESS_ROW_BAR,
  PROGRESS_ROW_COUNT,
  PROGRESS_ROW_LABEL,
  PROGRESS_ROWS,
  PROGRESS_ROWS_STYLE,
  type ProgressBarVariant,
} from '../../components/rebased/progressBar';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import RebasedIcon from '../../components/rebased/RebasedIcon.vue';
import RebasedProgressBar from '../../components/rebased/RebasedProgressBar.vue';
import RebasedStat from '../../components/rebased/RebasedStat.vue';
import RebasedToggle from '../../components/rebased/RebasedToggle.vue';
import { statGridClasses } from '../../components/rebased/stat';
import { pluralize } from '../../components/utils';
import type { MergeRequestBuckets } from '../../projections/population';
import { type ProjectPathRecord, useRecordFilter } from '../useRecordFilter';
import { ciTotals, type PipelineRecord } from './ciStats';
import RoleProjectFilter from './RoleProjectFilter.vue';

type CIMergeRequests = MergeRequestBuckets<PipelineRecord & ProjectPathRecord, PipelineRecord>;

const props = defineProps<{
  assignedMRs: CIMergeRequests;
  authoredMRs: CIMergeRequests;
  reviewedMRs: CIMergeRequests;
}>();

const {
  role,
  roleOptions,
  project,
  projectOptions,
  includePrivate,
  withheld,
  records: mergeRequests,
} = useRecordFilter({
  byRole: () => ({ authored: props.authoredMRs, reviewed: props.reviewedMRs, assigned: props.assignedMRs }),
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

// `WAITING_FOR_RESOURCE` as a person would read it; the published value is GitLab's own enum.
const statusLabel = (status: string): string => {
  const words = status.replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const STATUS_VARIANTS: Record<string, ProgressBarVariant> = {
  SUCCESS: 'success',
  FAILED: 'danger',
  SKIPPED: 'warning',
  MANUAL: 'info',
  RUNNING: 'info',
};

const statusVariant = (status: string): ProgressBarVariant => STATUS_VARIANTS[status] ?? 'neutral';
</script>

<template>
  <RebasedCard variant="unboxed" title="CI/CD impact">
    <template #filters>
      <RoleProjectFilter
        v-model:role="role"
        v-model:project="project"
        :role-options="roleOptions"
        :project-options="projectOptions"
      />

      <RebasedToggle v-if="withheld" v-model="includePrivate" label="Include private" />
    </template>

    <p v-if="ciStats.unread" class="gl-text-sm gl-leading-16 gl-text-subtle gl-mb-5">
      Not counted: the pipelines of {{ pluralize(ciStats.unread, 'merge request') }} this report could not read.
    </p>

    <div :class="[statGridClasses(3, 'hairline'), 'gl-mb-7']">
      <RebasedStat
        variant="hairline"
        title="Total pipelines"
        :value="ciStats.totalPipelines"
        :description="`Average duration: ${formatDuration(ciStats.averagePipelineDuration)}`"
        count-up
      />
      <RebasedStat
        variant="hairline"
        title="Total jobs"
        :value="ciStats.totalJobs"
        :description="`${formatFigure(ciStats.totalFailedJobs, { decimalPlaces: 0 })} failed`"
        count-up
      />
      <RebasedStat
        variant="hairline"
        title="Success rate"
        :value="ciStats.successRate"
        :decimal-places="1"
        unit="%"
        description="Share of all pipelines that passed"
        count-up
      />
    </div>

    <div class="gl-grid gl-grid-cols-1 lg:gl-grid-cols-2 gl-gap-5 gl-mb-7">
      <RebasedCard>
        <p class="gl-text-base gl-leading-20 gl-text-subtle gl-mb-5">Pipeline status distribution</p>
        <div :class="[PROGRESS_ROWS, 'gl-gap-y-3']" :style="PROGRESS_ROWS_STYLE">
          <div v-for="(count, status) in ciStats.pipelineStatusCounts" :key="status" :class="PROGRESS_ROW">
            <span :class="PROGRESS_ROW_LABEL">{{ statusLabel(status) }}</span>
            <RebasedProgressBar
              :class="PROGRESS_ROW_BAR"
              :value="count"
              :max="ciStats.totalPipelines"
              :variant="statusVariant(status)"
              :label="statusLabel(status)"
            />
            <span :class="PROGRESS_ROW_COUNT">
              <CountUp :end-val="count" :duration="2" />
            </span>
          </div>
        </div>
      </RebasedCard>

      <RebasedCard>
        <p class="gl-text-base gl-leading-20 gl-text-subtle gl-mb-5">Total pipeline duration</p>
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
