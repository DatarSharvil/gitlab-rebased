<script setup lang="ts">
import { LineChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components';
import { computed, ref } from 'vue';
import VChart from 'vue-echarts';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../components/CapabilityNotice.vue';
import { lineTrend } from '../components/charts';
import { useChart } from '../components/composables/useChart';
import { type ProjectPathRecord, useRecordFilter } from '../components/composables/useRecordFilter';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import RebasedSegmentedControl from '../components/rebased/RebasedSegmentedControl.vue';
import { dailyLines, milestoneLines, type TimelineMergeRequest, withoutMilestone } from './codeTimeline';
import RoleProjectFilter from './RoleProjectFilter.vue';

const props = defineProps<{
  publicAuthoredMergeRequests: (TimelineMergeRequest & ProjectPathRecord)[];
  publicReviewedMergeRequests: (TimelineMergeRequest & ProjectPathRecord)[];
  publicAssignedMergeRequests: (TimelineMergeRequest & ProjectPathRecord)[];
  capabilities: RunCapabilities;
}>();

const { colors, theme } = useChart([
  LineChart,
  TooltipComponent,
  GridComponent,
  LegendComponent,
  DataZoomComponent,
  ToolboxComponent,
]);

const VIEW_MODES = [
  { value: 'daily', text: 'Daily' },
  { value: 'milestone', text: 'By milestone' },
] as const;

const viewMode = ref<'daily' | 'milestone'>('daily');

const {
  role,
  roleOptions,
  project,
  projectOptions,
  records: mergeRequests,
} = useRecordFilter({
  byRole: () => ({
    authored: props.publicAuthoredMergeRequests,
    reviewed: props.publicReviewedMergeRequests,
    assigned: props.publicAssignedMergeRequests,
  }),
});

const chartOption = computed(() => {
  const daily = viewMode.value === 'daily';
  const points = (daily ? dailyLines : milestoneLines)(mergeRequests.value);
  const plot = (lines: (point: (typeof points)[number]) => number) =>
    points.map((point): number | [string, number] => (daily ? [point.label, lines(point)] : lines(point)));
  return lineTrend({
    categories: daily ? undefined : points.map((point) => point.label),
    axis: daily ? 'Date' : 'Milestone',
    valueAxis: 'Lines of Code',
    unit: 'lines',
    rotate: !daily,
    series: [
      { name: 'Additions', color: colors.value.change.additions, data: plot((point) => point.additions) },
      { name: 'Deletions', color: colors.value.change.deletions, data: plot((point) => -point.deletions) },
    ],
  });
});

const unmilestonedCount = computed(() => withoutMilestone(mergeRequests.value));
</script>

<template>
  <RebasedCard title="Code impact timeline">
    <template v-if="capabilities.diffStats" #filters>
      <RoleProjectFilter
        v-model:role="role"
        v-model:project="project"
        :role-options="roleOptions"
        :project-options="projectOptions"
      />

      <RebasedSegmentedControl v-model="viewMode" :options="VIEW_MODES" />
    </template>
    <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
    <template v-else>
      <div class="gl-h-48">
        <VChart :key="viewMode" :theme="theme" :option="chartOption" autoresize class="gl-w-full gl-h-full" />
      </div>

      <div class="gl-text-base gl-leading-20 gl-text-subtle gl-mt-5">
        <p>
          This chart shows the lines of code added and removed over time. Green areas represent additions, while red
          areas represent deletions.
          {{
            viewMode === 'milestone'
              ? 'Grouped by milestone to show progress across project phases.'
              : 'Shown by date to track daily coding activity.'
          }}
        </p>
        <p v-if="viewMode === 'milestone' && unmilestonedCount > 0" class="gl-mt-3">
          Note: {{ unmilestonedCount }} merge requests without milestones are not shown in the milestone view.
        </p>
      </div>
    </template>
  </RebasedCard>
</template>
