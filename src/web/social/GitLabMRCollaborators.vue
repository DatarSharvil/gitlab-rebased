<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { BarChart } from 'echarts/charts';
import { GridComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed, ref } from 'vue';
import VChart from 'vue-echarts';
import type { z } from 'zod';
import type { userDetailsOutputSchema } from '~/cli/user_info/user_details_etl';
import type { RunCapabilities } from '~/shared/capabilities';
import { asAxisRows, tooltipShell } from '../components/charts';
import { useChartColors, useChartTheme } from '../components/composables/useChartColors';
import { useIsMobile } from '../components/composables/useIsMobile';
import MergeRequestList from '../components/MergeRequestList.vue';
import RebasedAvatar from '../components/rebased/RebasedAvatar.vue';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import RebasedSegmentedControl from '../components/rebased/RebasedSegmentedControl.vue';
import RebasedToggle from '../components/rebased/RebasedToggle.vue';
import RebasedUserTitle from '../components/rebased/RebasedUserTitle.vue';
import { html } from '../components/tooltip';
import {
  type CommittedMergeRequest,
  commitCollaborators,
  type MergeRequestRole,
  RANKED_COLLABORATORS,
} from './mrCollaborators';

const props = defineProps<Props>();

use([CanvasRenderer, BarChart, TitleComponent, TooltipComponent, GridComponent]);

const colors = useChartColors();
const theme = useChartTheme();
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
  userDetails: z.infer<typeof userDetailsOutputSchema>;
  capabilities: RunCapabilities;
}

const ROLES = [
  { value: 'authored', text: 'Your MRs' },
  { value: 'reviewed', text: 'Reviewed MRs' },
  { value: 'assigned', text: 'Assigned MRs' },
] as const;

const selectedType = ref<MergeRequestRole>('authored');
const showDataLabels = ref(false);

const mergeRequests = computed(() => {
  const byType = {
    assigned: props.publicAssignedMergeRequests,
    reviewed: props.publicReviewedMergeRequests,
    authored: props.publicAuthoredMergeRequests,
  };
  return byType[selectedType.value];
});

const collaborators = computed(() => commitCollaborators(mergeRequests.value, props.currentUser, selectedType.value));

const ranked = computed(() => collaborators.value.slice(0, RANKED_COLLABORATORS));

const descriptionText = computed(() => {
  switch (selectedType.value) {
    case 'authored':
      return `${collaborators.value.length} people have contributed commits to merge requests you authored. 
      This shows everyone who committed directly to your MRs, helping you identify your closest code collaborators.`;
    case 'reviewed':
      return `${collaborators.value.length} people have authored or contributed to merge requests you reviewed. 
      This shows the developers whose code you've helped improve through code review.`;
    case 'assigned':
      return `${collaborators.value.length} people have contributed to merge requests assigned to you. 
      This shows everyone who committed to MRs you were responsible for.`;
    default:
      return '';
  }
});

const chartTitle = computed(() => {
  switch (selectedType.value) {
    case 'authored':
      return 'Top Contributors to Your MRs';
    case 'reviewed':
      return "Top Developers You've Reviewed";
    case 'assigned':
      return 'Top Contributors to Assigned MRs';
    default:
      return '';
  }
});

const barChartOption = computed<EChartsOption>(() => {
  const commitAxis = {
    type: 'value' as const,
    name: isMobile.value ? '' : 'Number of Commits',
    nameLocation: 'middle' as const,
    nameGap: 30,
    axisLabel: { color: colors.value.axisText, fontSize: isMobile.value ? 10 : 12 },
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
      color: colors.value.axisText,
      fontSize: isMobile.value ? 10 : 12,
      rotate: isMobile.value ? 0 : 45,
      width: 110,
      overflow: 'truncate' as const,
    },
  };

  return {
    color: ['#3b82f6'],
    textStyle: { color: colors.value.text },
    title: { text: chartTitle.value, left: 'center', textStyle: { fontSize: 18, color: colors.value.text } },
    tooltip: {
      trigger: 'axis',
      ...tooltipShell(colors.value),
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const rows = asAxisRows(params);
        return html`${rows[0].axisValueLabel ?? ''}: ${Number(rows[0].value)} commits`;
      },
    },
    grid: { left: '3%', right: '5%', bottom: isMobile.value ? '5%' : 90, top: 60, containLabel: true },
    xAxis: isMobile.value ? commitAxis : collaboratorAxis,
    yAxis: isMobile.value ? collaboratorAxis : commitAxis,
    series: [
      {
        name: 'Commits',
        type: 'bar' as const,
        itemStyle: { borderRadius: 4 },
        data: ranked.value.map((c) => c.commitCount),
        label: {
          show: showDataLabels.value,
          position: isMobile.value ? 'inside' : 'top',
          color: colors.value.text,
          fontSize: isMobile.value ? 10 : 12,
          formatter: ({ value }: { value: unknown }) => `${Number(value)} commits`,
        },
      },
    ],
  };
});

const truncate = (text: string, maxLength: number) => {
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
};

const userDetailsMap = computed(() => {
  const map = new Map();
  for (const user of props.userDetails.users) {
    map.set(user.username, user);
  }
  return map;
});
</script>

<template>
  <RebasedCard>
    <template #title>
      <RebasedUserTitle :current-user="currentUser" title="MR Collaborators" :instance-url="instanceUrl" />
    </template>

    <div class="gl-flex gl-flex-col gl-gap-5 gl-mb-5">
      <div class="gl-flex gl-flex-col sm:gl-flex-row gl-flex-wrap gl-gap-5 gl-items-start sm:gl-items-center">
        <RebasedToggle v-model="showDataLabels" label="Show Labels" class="gl-w-full sm:gl-w-auto" />
      </div>
      <RebasedSegmentedControl
        v-model="selectedType"
        :options="ROLES"
        look="joined"
        class="gl-w-full sm:gl-w-auto gl-overflow-x-auto"
      />
    </div>

    <RebasedCard variant="subtle" radius="xl">
      <p class="gl-text-base gl-leading-20 sm:gl-text-lg sm:gl-leading-24 gl-text-default gl-mb-5">
        {{ descriptionText }}
      </p>

      <div class="-gl-mx-4 sm:gl-mx-0" :class="isMobile ? 'gl-h-31' : 'gl-h-48'">
        <VChart :theme="theme" :option="barChartOption" autoresize class="gl-w-full gl-h-full" />
      </div>

      <div class="gl-mt-5 gl-grid gl-grid-cols-1 sm:gl-grid-cols-2 md:gl-grid-cols-3 lg:gl-grid-cols-4 gl-gap-3">
        <div
          v-for="collaborator in ranked"
          :key="collaborator.username"
          class="gl-flex gl-items-center gl-gap-3 gl-bg-strong gl-p-3 gl-rounded-lg gl-border-1 gl-border-strong hover:bg-(--gl-action-neutral-background-color-hover) gl-transition-colors"
        >
          <RebasedAvatar
            :entity-name="collaborator.username"
            :src="userDetailsMap.get(collaborator.username)?.avatarUrl"
            :size="24"
          />
          <div class="gl-min-w-0 gl-flex-1">
            <p class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-default gl-truncate">
              {{ truncate(collaborator.username, isMobile ? 15 : 20) }}
            </p>
            <p class="gl-text-xs gl-text-subtle">
              {{ collaborator.commitCount }} commits in {{ collaborator.mergeRequests.length }} MRs
            </p>
            <p class="gl-text-xs gl-text-subtle gl-truncate">
              {{
                truncate(userDetailsMap.get(collaborator.username)?.organization || 'Independent', isMobile ? 15 : 20)
              }}
            </p>
          </div>
        </div>
      </div>
    </RebasedCard>

    <div class="gl-mt-5 sm:gl-mt-7 gl-space-y-5">
      <div v-for="collaborator in ranked" :key="collaborator.username">
        <MergeRequestList
          :title="
            selectedType === 'reviewed'
              ? `MRs authored by ${collaborator.username}`
              : `MRs with contributions from ${collaborator.username}`
          "
          :instance-url="props.instanceUrl"
          :merge-requests="collaborator.mergeRequests"
          :capabilities="capabilities"
        />
      </div>
    </div>
  </RebasedCard>
</template>
