<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { BarChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { createPinia } from 'pinia';
import { computed, onMounted, ref } from 'vue';
import VChart from 'vue-echarts';
import type { z } from 'zod';
import type { mergeRequestsSchema } from '../../node/merge_request/merge_request_etl';
import type { RunCapabilities } from '../../shared/capabilities';
import MergeRequestList from '../MergeRequestList.vue';
import { useDarkModeStore } from '../stores/darkMode';
import { html } from '../tooltip';
import UserTitle from '../UserTitle.vue';
import { pluralize } from '../utils';

use([CanvasRenderer, BarChart, TitleComponent, TooltipComponent, GridComponent, LegendComponent]);

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
  darkModeStore.init();
});

interface Props {
  currentUser: string;
  instanceUrl: string;
  reviewedMergeRequests: z.infer<typeof mergeRequestsSchema>;
  capabilities: RunCapabilities;
}

const props = defineProps<Props>();

type PublicMergeRequest = z.infer<typeof mergeRequestsSchema>['publicMergeRequests'][number];
const includePrivate = ref(false);
const showDataLabels = ref(false);
const includeGitLabBot = ref(false);

const isGitLabBot = (username: string) => {
  return username === 'gitlab-bot';
};

const isUnknownUser = (username: string) => {
  return username === 'unknown';
};

const mergeRequests = computed(() => {
  return includePrivate.value
    ? [...props.reviewedMergeRequests.publicMergeRequests, ...props.reviewedMergeRequests.privateMergeRequests]
    : props.reviewedMergeRequests.publicMergeRequests;
});

const projectCollaborationStats = computed(() => {
  const projectStats = new Map<
    string,
    {
      projectName: string;
      projectFullPath: string;
      mergeRequests: Array<{
        mr: PublicMergeRequest;
        collaborators: Array<{
          username: string;
          commitCount: number;
        }>;
      }>;
    }
  >();

  for (const mr of mergeRequests.value) {
    if (mr.private) continue;

    if (!includeGitLabBot.value && isGitLabBot(mr.authorUsername)) continue;
    if (isUnknownUser(mr.authorUsername)) continue;

    const mrCollaborators = new Map<string, number>();

    if (mr.authorUsername !== props.currentUser) {
      mrCollaborators.set(
        mr.authorUsername,
        mr.commitCounts.reduce(
          (sum, count) => sum + (count.author === mr.authorUsername ? count.numberOfCommits : 0),
          0,
        ),
      );
    }

    for (const commit of mr.commitCounts) {
      if (!includeGitLabBot.value && isGitLabBot(commit.author)) continue;
      if (isUnknownUser(commit.author)) continue;
      if (commit.author !== props.currentUser) {
        mrCollaborators.set(commit.author, (mrCollaborators.get(commit.author) || 0) + commit.numberOfCommits);
      }
    }

    if (!projectStats.has(mr.projectId)) {
      projectStats.set(mr.projectId, {
        projectName: mr.projectName,
        projectFullPath: mr.projectFullPath,
        mergeRequests: [],
      });
    }

    const project = projectStats.get(mr.projectId);
    if (project) {
      project.mergeRequests.push({
        mr: mr,
        collaborators: Array.from(mrCollaborators.entries()).map(([username, commitCount]) => ({
          username,
          commitCount,
        })),
      });
    }
  }

  return Array.from(projectStats.values())
    .map((project) => ({
      ...project,
      mergeRequests: project.mergeRequests.sort((a, b) => b.collaborators.length - a.collaborators.length),
    }))
    .sort((a, b) => b.mergeRequests.length - a.mergeRequests.length)
    .slice(0, 10);
});

const chartSeries = computed(() => {
  const maxCollaborators = Math.max(
    ...projectCollaborationStats.value.flatMap((p) => p.mergeRequests.map((mr) => mr.collaborators.length)),
  );

  return Array.from({ length: maxCollaborators }, (_, i) => ({
    name: `${i + 1} ${i === 0 ? 'collaborator' : 'collaborators'}`,
    data: projectCollaborationStats.value.map((project) => {
      return project.mergeRequests.filter((mr) => mr.collaborators.length === i + 1).length;
    }),
  }));
});

const selectProject = ({ dataIndex }: { dataIndex?: number }) => {
  if (dataIndex === undefined) return;
  const projectName = projectCollaborationStats.value[dataIndex].projectFullPath;
  selectedProject.value = selectedProject.value === projectName ? null : projectName;
};

const labelColor = computed(() => (darkModeStore.isDark ? '#94a3b8' : '#475569'));

const chartOption = computed<EChartsOption>(() => ({
  color: ['#22c55e', '#eab308', '#ec4899', '#8b5cf6', '#f97316', '#06b6d4', '#ef4444', '#14b8a6', '#d946ef', '#f43f5e'],
  textStyle: { color: labelColor.value },
  title: {
    text: 'Number of Collaborators per Reviewed MR by Project',
    left: 'center',
    textStyle: { fontSize: 18, color: labelColor.value },
  },
  tooltip: {
    trigger: 'item',
    backgroundColor: darkModeStore.isDark ? 'rgba(23, 23, 23, 0.95)' : 'rgba(255, 255, 255, 0.95)',
    borderColor: 'transparent',
    textStyle: { color: darkModeStore.isDark ? '#e5e5e5' : '#1f2937' },
    formatter: (params) => {
      const { name, seriesName, value } = Array.isArray(params) ? params[0] : params;
      return html`${name ?? ''}<br />${seriesName ?? ''}: ${Math.round(Number(value))} MRs`;
    },
  },
  legend: { bottom: 0, textStyle: { color: labelColor.value } },
  grid: { left: 60, right: '4%', bottom: 96, top: 56, containLabel: true },
  xAxis: {
    type: 'category',
    data: projectCollaborationStats.value.map((p) => p.projectName),
    name: 'Projects',
    nameLocation: 'middle',
    nameGap: 78,
    // `containLabel` grows the grid to fit the labels, and a full project name rotated 45° is
    // taller than the chart, so without a cap the plot area collapses to nothing.
    axisLabel: { rotate: 45, color: labelColor.value, width: 110, overflow: 'truncate' },
  },
  yAxis: {
    type: 'value',
    name: 'Number of Merge Requests',
    nameLocation: 'middle',
    nameGap: 44,
    axisLabel: { color: labelColor.value, formatter: (val: number) => String(Math.round(val)) },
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
      color: labelColor.value,
      formatter: ({ value }) => String(Math.round(Number(value))),
    },
  })),
}));

const totalStats = computed(() => {
  const stats = {
    totalMRs: 0,
    totalCollaborators: new Set<string>(),
    avgCollaboratorsPerMR: 0,
  };

  let totalCollaboratorCount = 0;
  for (const project of projectCollaborationStats.value) {
    stats.totalMRs += project.mergeRequests.length;
    for (const mr of project.mergeRequests) {
      totalCollaboratorCount += mr.collaborators.length;
      for (const c of mr.collaborators) {
        stats.totalCollaborators.add(c.username);
      }
    }
  }

  stats.avgCollaboratorsPerMR = totalCollaboratorCount / stats.totalMRs;

  return stats;
});

const descriptionText = computed(() => {
  const { totalMRs, totalCollaborators, avgCollaboratorsPerMR } = totalStats.value;
  return `You've reviewed ${totalMRs} merge requests that involved collaboration between multiple developers. 
    These MRs included work from ${totalCollaborators.size} unique contributors, 
    with an average of ${avgCollaboratorsPerMR.toFixed(1)} people working on each MR.
    The chart below shows how many people collaborated on each MR, grouped by project.`;
});

const selectedProject = ref<string | null>(null);

const selectedProjectData = computed(() => {
  if (!selectedProject.value) return null;
  return projectCollaborationStats.value.find((p) => p.projectFullPath === selectedProject.value);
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
  <div class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="flex flex-col gap-4 mb-6">
      <UserTitle :current-user="currentUser" title="Review Collaborations" :instance-url="instanceUrl" />

      <div class="flex flex-wrap gap-4 items-center">
        <!-- Data Labels Toggle -->
        <div class="flex items-center">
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

        <!-- Privacy Toggle -->
        <div class="flex items-center">
          <label class="relative inline-flex items-center cursor-pointer">
            <input v-model="includePrivate" type="checkbox" class="sr-only peer" />
            <div
              class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
            ></div>
            <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300 whitespace-nowrap"
              >Include Private</span
            >
          </label>
        </div>

        <!-- GitLab Bot Toggle -->
        <div class="flex items-center">
          <label class="relative inline-flex items-center cursor-pointer">
            <input v-model="includeGitLabBot" type="checkbox" class="sr-only peer" />
            <div
              class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
            ></div>
            <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300 whitespace-nowrap"
              >Include GitLab Bot</span
            >
          </label>
        </div>
      </div>
    </div>

    <div class="bg-white dark:bg-neutral-900/50 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800">
      <p class="text-neutral-700 dark:text-neutral-300 mb-4">
        {{ descriptionText }}
      </p>

      <div class="h-[400px]">
        <VChart :option="chartOption" autoresize class="w-full h-full" @click="selectProject" />
      </div>
    </div>

    <!-- Selected Project Details -->
    <div v-if="selectedProjectData" class="mt-6 border-t border-neutral-200 dark:border-neutral-800 pt-6">
      <div class="flex justify-between items-center mb-4">
        <h3 class="text-lg font-semibold text-neutral-900 dark:text-white">
          {{ selectedProjectData.projectName }}
        </h3>
        <button
          class="p-1 text-neutral-400 hover:text-neutral-600 dark:text-neutral-500 dark:hover:text-neutral-300 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          @click="selectedProject = null"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div class="space-y-2">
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
  </div>
</template>
