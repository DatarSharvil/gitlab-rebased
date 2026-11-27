<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { BarChart } from 'echarts/charts';
import { GridComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import type { RunCapabilities } from '~/shared/capabilities';
import { asAxisRows } from '../../components/charts';
import { useChart } from '../../components/composables/useChart';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import RebasedSegmentedControl from '../../components/rebased/RebasedSegmentedControl.vue';
import { html } from '../../components/tooltip';
import { useRecordFilter } from '../useRecordFilter';
import {
  type CommittedMergeRequest,
  commitCollaborators,
  type MergeRequestRole,
  mergedMonth,
  RANKED_COLLABORATORS,
} from './mrCollaborators';
import PersonChips from './PersonChips.vue';
import PersonPanel from './PersonPanel.vue';
import { useIsMobile } from './useIsMobile';
import { usePickedPerson } from './usePickedPerson';

const props = defineProps<Props>();

const { chart, theme } = useChart([BarChart, TitleComponent, TooltipComponent, GridComponent]);

const isMobile = useIsMobile();

interface CollaboratorMergeRequest extends CommittedMergeRequest {
  webUrl: string;
  title: string;
  mergedAt?: string | null;
  totalLinesAdded: number;
  totalLinesDeleted: number;
}

interface Props {
  currentUser: string;
  instanceUrl: string;
  publicAssignedMergeRequests: CollaboratorMergeRequest[];
  publicAuthoredMergeRequests: CollaboratorMergeRequest[];
  publicReviewedMergeRequests: CollaboratorMergeRequest[];
  capabilities: RunCapabilities;
}

const {
  role,
  roleOptions,
  records: mergeRequests,
} = useRecordFilter({
  byRole: () => ({
    authored: props.publicAuthoredMergeRequests,
    reviewed: props.publicReviewedMergeRequests,
    assigned: props.publicAssignedMergeRequests,
  }),
});

const collaborators = computed(() => commitCollaborators(mergeRequests.value, props.currentUser, role.value));

const ranked = computed(() => collaborators.value.slice(0, RANKED_COLLABORATORS));

const chips = computed(() =>
  collaborators.value.map(({ username, commitCount }) => ({ username, count: commitCount })),
);

const { picked, person, pick } = usePickedPerson(() => collaborators.value);

const CHART_TITLES: Record<MergeRequestRole, string> = {
  authored: 'Top contributors to your merge requests',
  reviewed: "Top developers you've reviewed",
  assigned: 'Top contributors to assigned merge requests',
};

const barChartOption = computed<EChartsOption>(() => {
  const commitAxis = {
    type: 'value' as const,
    name: isMobile.value ? '' : 'Number of Commits',
    nameLocation: 'middle' as const,
    nameGap: 30,
    axisLabel: { fontSize: isMobile.value ? 10 : 12 },
  };
  const collaboratorAxis = {
    type: 'category' as const,
    // Only as a y-axis, which echarts starts at the bottom; as the x-axis on desktop it already runs the right way.
    inverse: isMobile.value,
    data: ranked.value.map((c) => c.username),
    name: isMobile.value ? '' : 'Collaborator',
    nameLocation: 'middle' as const,
    nameGap: 74,
    axisLabel: {
      fontSize: isMobile.value ? 10 : 12,
      rotate: isMobile.value ? 0 : 45,
      width: 110,
      overflow: 'truncate' as const,
    },
  };

  return {
    title: { text: CHART_TITLES[role.value], left: 'center', textStyle: { fontSize: 18 } },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const rows = asAxisRows(params);
        return html`${rows[0].axisValueLabel ?? ''}: ${Number(rows[0].value)} commits`;
      },
    },
    grid: { left: '3%', right: '5%', bottom: isMobile.value ? '5%' : 24, top: 60, containLabel: true },
    xAxis: isMobile.value ? commitAxis : collaboratorAxis,
    yAxis: isMobile.value ? collaboratorAxis : commitAxis,
    series: [
      {
        name: 'Commits',
        type: 'bar' as const,
        itemStyle: {
          ...chart.value.seriesFill(chart.value.role(role.value)),
          borderRadius: isMobile.value ? [0, 3, 3, 0] : [2, 2, 0, 0],
        },
        data: ranked.value.map((c) => c.commitCount),
      },
    ],
  };
});
</script>

<template>
  <RebasedCard variant="unboxed" title="Merge request collaborators">
    <template #filters>
      <RebasedSegmentedControl
        v-model="role"
        :options="roleOptions"
        look="joined"
        class="gl-w-full sm:gl-w-auto gl-overflow-x-auto"
      />
    </template>

    <div class="-gl-mx-4 sm:gl-mx-0 gl-h-31 sm:gl-h-48">
      <VChart
        :theme="theme"
        :option="barChartOption"
        autoresize
        class="gl-w-full gl-h-full"
        @click="pick($event.name)"
      />
    </div>

    <PersonChips :people="chips" :ranked="RANKED_COLLABORATORS" :picked="picked" @pick="pick" />

    <PersonPanel
      v-if="person"
      ref="person-panel"
      :username="person.username"
      :instance-url="instanceUrl"
      :figures="[
        { label: 'Commits', value: person.commitCount },
        { label: 'Merge requests', value: person.mergeRequests.length },
        { label: 'Merged', value: person.merged },
        { label: 'Last merged', value: person.lastMerged ?? '—' },
      ]"
    >
      <li v-for="mr in person.mergeRequests" :key="mr.webUrl">
        <RebasedCard padding="compact">
          <a
            :href="mr.webUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="gl-text-base gl-leading-20 kit-link gl-wrap-break-word gl-font-semibold"
          >
            {{ mr.title }}
          </a>
          <div class="gl-mt-2 gl-flex gl-flex-wrap gl-items-center gl-gap-3 gl-text-sm gl-text-subtle">
            <span>{{ mergedMonth(mr) ? `Merged ${mergedMonth(mr)}` : 'Not merged' }}</span>
            <template v-if="capabilities.diffStats">
              <span>•</span>
              <span class="gl-text-success">+{{ mr.totalLinesAdded }}</span>
              <span class="gl-text-danger">-{{ mr.totalLinesDeleted }}</span>
            </template>
          </div>
        </RebasedCard>
      </li>
    </PersonPanel>
  </RebasedCard>
</template>
