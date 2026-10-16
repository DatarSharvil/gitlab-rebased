<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { BarChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed, ref } from 'vue';
import VChart from 'vue-echarts';
import type { RunCapabilities } from '~/shared/capabilities';
import { legend, tooltipShell } from '../components/charts';
import { useChartColors, useChartTheme } from '../components/composables/useChartColors';
import MergeRequestList from '../components/MergeRequestList.vue';
import RebasedButton from '../components/rebased/RebasedButton.vue';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import RebasedToggle from '../components/rebased/RebasedToggle.vue';
import RebasedUserTitle from '../components/rebased/RebasedUserTitle.vue';
import { html } from '../components/tooltip';
import { pluralize } from '../components/utils';
import {
  collaborationTotals,
  largestCollaboration,
  projectCollaborations,
  type ReviewedCollaboration,
} from './reviewCollaborations';

const props = defineProps<Props>();

use([CanvasRenderer, BarChart, TitleComponent, TooltipComponent, GridComponent, LegendComponent]);

const colors = useChartColors();
const theme = useChartTheme();

interface ReviewedMergeRequest extends ReviewedCollaboration {
  webUrl: string;
  title: string;
  mergedAt?: string | null;
  totalLinesAdded: number;
  totalLinesDeleted: number;
}

interface Props {
  currentUser: string;
  instanceUrl: string;
  publicReviewedMergeRequests: ReviewedMergeRequest[];
  capabilities: RunCapabilities;
}

const showDataLabels = ref(false);

const projects = computed(() => projectCollaborations(props.publicReviewedMergeRequests, props.currentUser));

const chartSeries = computed(() => {
  const maxCollaborators = largestCollaboration(projects.value);

  return Array.from({ length: maxCollaborators }, (_, i) => ({
    name: `${i + 1} ${i === 0 ? 'collaborator' : 'collaborators'}`,
    data: projects.value.map((project) => {
      return project.mergeRequests.filter((mr) => mr.collaborators.length === i + 1).length;
    }),
  }));
});

const selectProject = ({ dataIndex }: { dataIndex?: number }) => {
  if (dataIndex === undefined) return;
  const projectName = projects.value[dataIndex].projectFullPath;
  selectedProject.value = selectedProject.value === projectName ? null : projectName;
};

const chartOption = computed<EChartsOption>(() => ({
  color: ['#22c55e', '#eab308', '#ec4899', '#8b5cf6', '#f97316', '#06b6d4', '#ef4444', '#14b8a6', '#d946ef', '#f43f5e'],
  textStyle: { color: colors.value.text },
  title: {
    text: 'Number of Collaborators per Reviewed MR by Project',
    left: 'center',
    textStyle: { fontSize: 18, color: colors.value.text },
  },
  tooltip: {
    trigger: 'item',
    ...tooltipShell(colors.value),
    formatter: (params) => {
      const { name, seriesName, value } = Array.isArray(params) ? params[0] : params;
      return html`${name ?? ''}<br />${seriesName ?? ''}: ${Math.round(Number(value))} MRs`;
    },
  },
  legend: legend({ color: colors.value.axisText }),
  grid: { left: 60, right: '4%', bottom: 96, top: 56, containLabel: true },
  xAxis: {
    type: 'category',
    data: projects.value.map((p) => p.projectName),
    name: 'Projects',
    nameLocation: 'middle',
    nameGap: 78,
    axisLabel: { rotate: 45, color: colors.value.axisText, width: 110, overflow: 'truncate' },
  },
  yAxis: {
    type: 'value',
    name: 'Number of Merge Requests',
    nameLocation: 'middle',
    nameGap: 44,
    axisLabel: { color: colors.value.axisText, formatter: (val: number) => String(Math.round(val)) },
  },
  series: chartSeries.value.map((series) => ({
    name: series.name,
    type: 'bar',
    stack: 'collaborators',
    barMaxWidth: '70%',
    itemStyle: { borderRadius: 4 },
    data: series.data,
    label: {
      show: showDataLabels.value,
      color: colors.value.text,
      formatter: ({ value }) => String(Math.round(Number(value))),
    },
  })),
}));

const descriptionText = computed(() => {
  const { mergeRequests, collaborators, collaboratorsPerMergeRequest } = collaborationTotals(projects.value);
  return `You've reviewed ${mergeRequests} merge requests that involved collaboration between multiple developers. 
    These MRs included work from ${collaborators} unique contributors, 
    with an average of ${collaboratorsPerMergeRequest.toFixed(1)} people working on each MR.
    The chart below shows how many people collaborated on each MR, grouped by project.`;
});

const selectedProject = ref<string | null>(null);

const selectedProjectData = computed(() => {
  if (!selectedProject.value) return null;
  return projects.value.find((p) => p.projectFullPath === selectedProject.value);
});

const groupedMergeRequests = computed(() => {
  if (!selectedProjectData.value) return [];

  const grouped = new Map<
    number,
    { collaboratorCount: number; mergeRequests: typeof selectedProjectData.value.mergeRequests }
  >();

  for (const mrData of selectedProjectData.value.mergeRequests) {
    const count = mrData.collaborators.length;
    if (!grouped.has(count)) {
      grouped.set(count, { collaboratorCount: count, mergeRequests: [] });
    }
    grouped.get(count)?.mergeRequests.push(mrData);
  }

  return Array.from(grouped.values()).sort((a, b) => b.collaboratorCount - a.collaboratorCount);
});
</script>

<template>
  <RebasedCard>
    <div class="gl-flex gl-flex-col gl-gap-5 gl-mb-6">
      <RebasedUserTitle :current-user="currentUser" title="Review Collaborations" :instance-url="instanceUrl" />

      <div class="gl-flex gl-flex-wrap gl-gap-5 gl-items-center">
        <RebasedToggle v-model="showDataLabels" label="Show Labels" />
      </div>
    </div>

    <RebasedCard variant="subtle" radius="xl">
      <p class="gl-text-default gl-mb-5">
        {{ descriptionText }}
      </p>

      <div class="gl-h-48">
        <VChart :theme="theme" :option="chartOption" autoresize class="gl-w-full gl-h-full" @click="selectProject" />
      </div>
    </RebasedCard>

    <div v-if="selectedProjectData" class="gl-mt-6 gl-border-t-1 gl-border-default gl-pt-6">
      <div class="gl-flex gl-justify-between gl-items-center gl-mb-5">
        <h3 class="gl-heading-4 gl-mb-0">
          {{ selectedProjectData.projectName }}
        </h3>
        <RebasedButton category="tertiary" icon="close" aria-label="Clear selection" @click="selectedProject = null" />
      </div>

      <div class="gl-space-y-3">
        <div v-for="group in groupedMergeRequests" :key="group.collaboratorCount">
          <MergeRequestList
            :title="pluralize(group.collaboratorCount, 'collaborator')"
            :instance-url="props.instanceUrl"
            :merge-requests="group.mergeRequests.map((mr) => mr.mr)"
            :capabilities="capabilities"
          />
        </div>
      </div>
    </div>
  </RebasedCard>
</template>
