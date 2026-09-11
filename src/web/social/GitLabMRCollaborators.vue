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
import { asAxisRows, foreground, tooltipShell } from '../components/charts';
import { useDarkMode } from '../components/composables/useDarkMode';
import { useIsMobile } from '../components/composables/useIsMobile';
import MergeRequestList from '../components/MergeRequestList.vue';
import { html } from '../components/tooltip';
import UserAvatar from '../components/UserAvatar.vue';
import UserTitle from '../components/UserTitle.vue';
import {
  type CommittedMergeRequest,
  commitCollaborators,
  type MergeRequestRole,
  RANKED_COLLABORATORS,
} from './mrCollaborators';

use([CanvasRenderer, BarChart, TitleComponent, TooltipComponent, GridComponent]);

const isDark = useDarkMode();
const isMobile = useIsMobile();

// A commit author is content, so the page hands over public merge requests alone: a private record
// names nobody who committed to it. What the fold reads is `CommittedMergeRequest`; the fields
// below it are the nested list's.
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

const props = defineProps<Props>();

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

/** The head of the ranking, which is what the chart and the lists below it have room for. */
const ranked = computed(() => collaborators.value.slice(0, RANKED_COLLABORATORS));

// Update the description text based on the selected type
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

// Bar chart options
const labelColor = computed(() => foreground('network', isDark.value));

const barChartOption = computed<EChartsOption>(() => {
  const commitAxis = {
    type: 'value' as const,
    name: isMobile.value ? '' : 'Number of Commits',
    nameLocation: 'middle' as const,
    nameGap: 30,
    axisLabel: { color: labelColor.value, fontSize: isMobile.value ? 10 : 12 },
  };
  const collaboratorAxis = {
    type: 'category' as const,
    // Only as a y-axis: echarts starts one at the bottom, and these are ranked. As the x-axis on
    // desktop it already runs the right way.
    inverse: isMobile.value,
    data: ranked.value.map((c) => c.username),
    name: isMobile.value ? '' : 'Collaborator',
    nameLocation: 'middle' as const,
    nameGap: 74,
    axisLabel: {
      color: labelColor.value,
      fontSize: isMobile.value ? 10 : 12,
      rotate: isMobile.value ? 0 : 45,
      width: 110,
      overflow: 'truncate' as const,
    },
  };

  return {
    color: ['#3b82f6'],
    textStyle: { color: labelColor.value },
    title: { text: chartTitle.value, left: 'center', textStyle: { fontSize: 18, color: labelColor.value } },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      ...tooltipShell(isDark.value),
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
          color: labelColor.value,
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

// Create a map of usernames to their details
const userDetailsMap = computed(() => {
  const map = new Map();
  for (const user of props.userDetails.users) {
    map.set(user.username, user);
  }
  return map;
});
</script>

<template>
  <div class="p-4 sm:p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="flex flex-col gap-4 mb-6">
      <UserTitle :current-user="currentUser" title="MR Collaborators" :instance-url="instanceUrl" />

      <div class="flex flex-col sm:flex-row flex-wrap gap-4 items-start sm:items-center">
        <!-- Data Labels Toggle -->
        <div class="flex items-center w-full sm:w-auto">
          <label class="relative inline-flex items-center cursor-pointer">
            <input v-model="showDataLabels" type="checkbox" class="sr-only peer" />
            <div
              class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
            ></div>
            <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300 whitespace-nowrap"
              >Show Labels</span
            >
          </label>
        </div>
      </div>
      <!-- MR Type Tabs -->
      <div class="flex rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1 w-full sm:w-auto overflow-x-auto">
        <button
          v-for="type in ['authored', 'reviewed', 'assigned']"
          :key="type"
          :class="[
            'px-4 py-2 text-sm font-medium rounded-md transition-all duration-200 whitespace-nowrap flex-1 sm:flex-auto focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
            selectedType === type
              ? 'bg-blue-500 text-white'
              : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
          ]"
          @click="selectedType = type as MergeRequestRole"
        >
          <span v-if="type === 'authored'">Your MRs</span>
          <span v-else-if="type === 'reviewed'">Reviewed MRs</span>
          <span v-else>Assigned MRs</span>
        </button>
      </div>
    </div>

    <div
      class="bg-white dark:bg-neutral-900/50 p-3 sm:p-4 rounded-xl border border-neutral-200 dark:border-neutral-800"
    >
      <p class="text-sm sm:text-base text-neutral-700 dark:text-neutral-300 mb-4">
        {{ descriptionText }}
      </p>

      <div class="-mx-3 sm:mx-0" :class="isMobile ? 'h-[250px]' : 'h-[400px]'">
        <VChart :option="barChartOption" autoresize class="w-full h-full" />
      </div>

      <!-- Top Collaborators Avatars -->
      <div class="mt-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
        <div
          v-for="collaborator in ranked"
          :key="collaborator.username"
          class="flex items-center gap-2 bg-neutral-100 dark:bg-neutral-800 p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-500 transition-colors"
        >
          <UserAvatar
            :username="collaborator.username"
            :avatar-url="userDetailsMap.get(collaborator.username)?.avatarUrl"
            :size="24"
          />
          <div class="min-w-0 flex-1">
            <p class="text-xs font-medium text-neutral-900 dark:text-neutral-200 truncate">
              {{ truncate(collaborator.username, isMobile ? 15 : 20) }}
            </p>
            <p class="text-[10px] text-neutral-600 dark:text-neutral-400">
              {{ collaborator.commitCount }} commits in {{ collaborator.mergeRequests.length }} MRs
            </p>
            <p class="text-[10px] text-neutral-600 dark:text-neutral-400 truncate">
              {{
                truncate(userDetailsMap.get(collaborator.username)?.organization || 'Independent', isMobile ? 15 : 20)
              }}
            </p>
          </div>
        </div>
      </div>
    </div>

    <!-- Detailed List Section -->
    <div class="mt-6 sm:mt-8 space-y-4">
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
  </div>
</template>
