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
import CapabilityNotice from '../components/CapabilityNotice.vue';
import { asAxisRows, foreground, tooltipShell } from '../components/charts';
import { useDarkMode } from '../components/composables/useDarkMode';
import { useIsMobile } from '../components/composables/useIsMobile';
import { html } from '../components/tooltip';
import UserAvatar from '../components/UserAvatar.vue';
import UserTitle from '../components/UserTitle.vue';
import {
  type InteractionActivity,
  type InteractionDimension,
  type InteractionSources,
  interactionPaths,
  interactions,
  RANKED_INTERACTIONS,
} from './interactions';
import UserProfileTooltip from './UserProfileTooltip.vue';

use([CanvasRenderer, BarChart, TitleComponent, TooltipComponent, GridComponent]);

const isDark = useDarkMode();
const showDataLabels = ref(false);
const isMobile = useIsMobile();

// A collaborator is content, so the page hands over public records alone: a private record names
// nobody who commented on it. `src/web/projections/socialSources.ts` says why the last two are spelled so.
interface Props extends InteractionSources {
  currentUser: string;
  instanceUrl: string;
  userDetails: z.infer<typeof userDetailsOutputSchema>;
  capabilities: RunCapabilities;
}

const props = defineProps<Props>();

const epicsUnavailable = computed(() => selectedDimension.value === 'epics' && !props.capabilities.epics);

interface UserData {
  bio: string | null;
  jobTitle: string | null;
  organization: string | null;
  createdAt: string;
  groupCount: number | null;
  avatarUrl: string | null;
  starredProjects: Array<{
    name: string;
    fullPath: string;
  }>;
}

// Add tooltip state
const tooltipState = ref({
  show: false,
  x: 0,
  y: 0,
  username: '',
  userData: null as UserData | null,
});

// Handle tooltip visibility
const showTooltip = (event: MouseEvent, username: string) => {
  const userData = userDetailsMap.value.get(username);
  tooltipState.value = {
    show: true,
    x: event.clientX,
    y: event.clientY,
    username,
    userData: userData ?? null,
  };
};

const hideTooltip = () => {
  tooltipState.value.show = false;
};

const selectedDimension = ref<InteractionDimension>('all');
const selectedActivity = ref<InteractionActivity>('comments');
const selectedProject = ref<string>('all');

const projectOptions = computed(() => interactionPaths(props, selectedDimension.value));

// Create a map of usernames to their details
const userDetailsMap = computed(() => {
  const map = new Map();
  for (const user of props.userDetails.users) {
    map.set(user.username, user);
  }
  return map;
});

const truncate = (text: string, maxLength: number) => {
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
};

// Who the reader interacted with, busiest first, with the profile each name is rendered beside.
const interactionStats = computed(() =>
  interactions(
    props,
    selectedActivity.value,
    { dimension: selectedDimension.value, path: selectedProject.value },
    props.currentUser,
  ).map((interaction) => ({
    ...interaction,
    avatarUrl: userDetailsMap.value.get(interaction.username)?.avatarUrl,
    organization: userDetailsMap.value.get(interaction.username)?.organization,
  })),
);

const chartStats = computed(() => interactionStats.value.slice(0, RANKED_INTERACTIONS));

// Bar chart options for top contributors
const labelColor = computed(() => foreground('network', isDark.value));

const seriesName = computed(() =>
  selectedActivity.value === 'reviews_received'
    ? 'Reviews Given'
    : selectedActivity.value === 'reviews_given'
      ? 'MRs Reviewed'
      : 'Comments',
);

const barPalette = ['#3b82f6', '#60a5fa', '#93c5fd', '#bfdbfe', '#dbeafe'].reverse();

const barChartOption = computed<EChartsOption>(() => ({
  textStyle: { color: labelColor.value },
  title: {
    text:
      selectedActivity.value === 'reviews_received'
        ? 'Top Reviewers of Your MRs'
        : selectedActivity.value === 'reviews_given'
          ? 'Top Authors You Reviewed'
          : 'Top 10 Commenters',
    left: 'center',
    textStyle: { fontSize: 18, color: labelColor.value },
  },
  tooltip: {
    trigger: 'axis',
    axisPointer: { type: 'shadow' },
    ...tooltipShell(isDark.value),
    formatter: (params) => {
      const rows = asAxisRows(params);
      return html`${rows[0].axisValueLabel ?? ''}<br />${seriesName.value}: ${Number(rows[0].value).toLocaleString()}`;
    },
  },
  grid: { left: '3%', right: '8%', bottom: '3%', top: 60, containLabel: true },
  xAxis: {
    type: 'value',
    axisLabel: { color: labelColor.value },
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { lineStyle: { color: isDark.value ? '#334155' : '#e2e8f0', type: 'dashed' } },
  },
  yAxis: {
    type: 'category',
    // echarts starts a category axis at the bottom; this is a leaderboard, so the first is the top.
    inverse: true,
    data: chartStats.value.map((stat) => stat.username),
    axisLabel: { color: labelColor.value },
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { show: false },
  },
  series: [
    {
      name: seriesName.value,
      type: 'bar' as const,
      // One colour per bar, so each datum carries its own rather than the series carrying one.
      data: chartStats.value.map((stat, index) => ({
        value: stat.count,
        itemStyle: { color: barPalette[index % barPalette.length], borderRadius: 4 },
      })),
      label: {
        show: showDataLabels.value,
        position: 'right',
        color: labelColor.value,
        fontWeight: 'bold',
        formatter: ({ value }: { value: unknown }) => `  ${Number(value).toLocaleString()}`,
      },
    },
  ],
}));

// Add computed property for grouped interactions
const groupedInteractions = computed(() => {
  const title =
    selectedActivity.value === 'reviews_received'
      ? 'People who reviewed your work'
      : selectedActivity.value === 'reviews_given'
        ? 'People whose work you reviewed'
        : 'People who commented on your work';

  const subtitle =
    selectedDimension.value === 'all'
      ? 'across all dimensions'
      : selectedDimension.value === 'merge_requests'
        ? 'on your merge requests'
        : selectedDimension.value === 'issues'
          ? 'on your issues'
          : 'on your epics';

  const projectFilter = selectedProject.value === 'all' ? '' : ` in ${selectedProject.value}`;

  return {
    title: `${title} ${subtitle}${projectFilter}`,
    stats: interactionStats.value,
  };
});
</script>

<template>
  <div class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="flex flex-col mb-6">
      <UserTitle :current-user="props.currentUser" title="Top Interactions" :instance-url="props.instanceUrl" />

      <div class="flex flex-col sm:flex-row flex-wrap gap-4 items-start sm:items-center">
        <!-- Activity Type Select -->
        <select
          v-model="selectedActivity"
          class="w-full sm:w-auto bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg px-3 py-2 text-sm border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
        >
          <option value="comments">Comments</option>
          <option value="reviews_received">Reviews Received</option>
          <option value="reviews_given">Reviews Given</option>
        </select>

        <!-- Dimension Select -->
        <select
          v-model="selectedDimension"
          class="w-full sm:w-auto bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg px-3 py-2 text-sm border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
        >
          <option value="all">All Dimensions</option>
          <option value="merge_requests">Your MRs</option>
          <option value="issues">Your Issues</option>
          <option value="epics">Your Epics</option>
        </select>

        <!-- Project Select -->
        <select
          v-model="selectedProject"
          class="w-full sm:w-auto bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg px-3 py-2 text-sm border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
        >
          <option v-for="option in projectOptions" :key="option" :value="option">
            {{ option === 'all' ? 'All Projects/Groups' : truncate(option, 40) }}
          </option>
        </select>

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
    </div>

    <div class="bg-white dark:bg-neutral-900/50 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800">
      <div class="overflow-x-auto mt-2">
        <div class="min-w-[300px] sm:min-w-[500px] lg:min-w-[600px] min-h-[200px] sm:min-h-[250px]">
          <CapabilityNotice v-if="epicsUnavailable" capability="epics" />
          <div v-else :class="isMobile ? 'h-[350px]' : 'h-[400px]'">
            <VChart :option="barChartOption" autoresize class="w-full h-full" />
          </div>
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 mt-2">
        <div
          v-for="stat in chartStats"
          :key="stat.username"
          class="flex items-center gap-2 bg-neutral-100 dark:bg-neutral-800 p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-500 transition-colors"
          @mouseenter="showTooltip($event, stat.username)"
          @mouseleave="hideTooltip"
        >
          <UserAvatar :username="stat.username" :avatar-url="stat.avatarUrl" :size="24" />
          <div class="min-w-0 flex-1">
            <p class="text-xs font-medium text-neutral-900 dark:text-neutral-200 truncate">
              {{ truncate(stat.username, 20) }}
            </p>

            <p class="text-[10px] text-neutral-600 dark:text-neutral-400">
              {{ truncate(stat.organization || 'Independent', 20) }}
            </p>
            <p class="text-[10px] text-neutral-600 dark:text-neutral-400">
              {{ stat.count }}
              {{
                selectedActivity === 'comments'
                  ? 'comments'
                  : selectedActivity === 'reviews_received'
                    ? 'reviews given'
                    : 'MRs reviewed'
              }}
            </p>
          </div>
        </div>
      </div>
    </div>

    <!-- New collapsible list section -->
    <div v-if="!epicsUnavailable" class="mt-8 space-y-4">
      <details class="group">
        <summary
          class="flex flex-col sm:flex-row items-start sm:items-center gap-2 p-4 bg-white dark:bg-neutral-900/50 rounded cursor-pointer hover:bg-neutral-200/80 dark:hover:bg-neutral-800/70 transition-colors"
        >
          <span class="font-bold dark:text-white">{{ groupedInteractions.title }}</span>
          <span class="text-neutral-600 dark:text-neutral-400"> ({{ groupedInteractions.stats.length }} people) </span>
        </summary>
        <div class="mt-4 space-y-4">
          <div
            v-for="user in groupedInteractions.stats"
            :key="user.username"
            class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg hover:bg-neutral-200/80 dark:hover:bg-neutral-800/70 transition-colors"
            @mouseenter="showTooltip($event, user.username)"
            @mouseleave="hideTooltip"
          >
            <div class="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <UserAvatar :username="user.username" :avatar-url="user.avatarUrl" :size="40" />
              <div class="flex-1 min-w-0">
                <div class="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                  <a
                    :href="`${instanceUrl}/${user.username}`"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 hover:underline font-medium"
                  >
                    @{{ user.username }}
                  </a>
                  <span class="hidden sm:inline text-neutral-600 dark:text-neutral-400">•</span>
                  <span class="text-neutral-600 dark:text-neutral-400 text-sm">{{
                    user.organization || 'Independent'
                  }}</span>
                </div>
                <div class="mt-2 flex items-center gap-2">
                  <span
                    class="px-2 py-1 text-sm bg-blue-100 text-blue-800 dark:bg-blue-800 dark:text-blue-100 rounded-full"
                  >
                    {{
                      selectedActivity === 'comments'
                        ? `${user.count} comments`
                        : selectedActivity === 'reviews_received'
                          ? `${user.count} reviews given`
                          : `${user.count} MRs reviewed`
                    }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </details>
    </div>

    <!-- User Profile Tooltip -->
    <UserProfileTooltip
      v-if="tooltipState.userData"
      :show="tooltipState.show"
      :x="tooltipState.x"
      :y="tooltipState.y"
      :username="tooltipState.username"
      :instance-url="instanceUrl"
      v-bind="tooltipState.userData"
    />
  </div>
</template>
