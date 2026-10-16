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
import { asAxisRows, tooltipShell } from '../components/charts';
import { useChartColors, useChartTheme } from '../components/composables/useChartColors';
import RebasedAvatar from '../components/rebased/RebasedAvatar.vue';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import RebasedToggle from '../components/rebased/RebasedToggle.vue';
import RebasedUserTitle from '../components/rebased/RebasedUserTitle.vue';
import { html } from '../components/tooltip';
import {
  type InteractionActivity,
  type InteractionDimension,
  type InteractionSources,
  interactionPaths,
  interactions,
  RANKED_INTERACTIONS,
} from './interactions';
import UserProfileTooltip from './UserProfileTooltip.vue';

const props = defineProps<Props>();

use([CanvasRenderer, BarChart, TitleComponent, TooltipComponent, GridComponent]);

const colors = useChartColors();
const theme = useChartTheme();
const showDataLabels = ref(false);

interface Props extends InteractionSources {
  currentUser: string;
  instanceUrl: string;
  userDetails: z.infer<typeof userDetailsOutputSchema>;
  capabilities: RunCapabilities;
}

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

const tooltipState = ref({
  show: false,
  x: 0,
  y: 0,
  username: '',
  userData: null as UserData | null,
});

const showTooltip = (event: MouseEvent | FocusEvent, username: string) => {
  const userData = userDetailsMap.value.get(username);
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  tooltipState.value = {
    show: true,
    x: event instanceof MouseEvent ? event.clientX : box.left + box.width / 2,
    y: event instanceof MouseEvent ? event.clientY : box.bottom,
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

const seriesName = computed(() =>
  selectedActivity.value === 'reviews_received'
    ? 'Reviews Given'
    : selectedActivity.value === 'reviews_given'
      ? 'MRs Reviewed'
      : 'Comments',
);

const barPalette = ['#3b82f6', '#60a5fa', '#93c5fd', '#bfdbfe', '#dbeafe'].reverse();

const barChartOption = computed<EChartsOption>(() => ({
  textStyle: { color: colors.value.text },
  title: {
    text:
      selectedActivity.value === 'reviews_received'
        ? 'Top Reviewers of Your MRs'
        : selectedActivity.value === 'reviews_given'
          ? 'Top Authors You Reviewed'
          : 'Top 10 Commenters',
    left: 'center',
    textStyle: { fontSize: 18, color: colors.value.text },
  },
  tooltip: {
    trigger: 'axis',
    ...tooltipShell(colors.value),
    axisPointer: { type: 'shadow' },
    formatter: (params) => {
      const rows = asAxisRows(params);
      return html`${rows[0].axisValueLabel ?? ''}<br />${seriesName.value}: ${Number(rows[0].value).toLocaleString()}`;
    },
  },
  grid: { left: '3%', right: '8%', bottom: '3%', top: 60, containLabel: true },
  xAxis: {
    type: 'value',
    axisLabel: { color: colors.value.axisText },
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { lineStyle: { color: colors.value.axisLine, type: 'dashed' } },
  },
  yAxis: {
    type: 'category',
    // echarts starts a category axis at the bottom; this is a leaderboard, so the first is the top.
    inverse: true,
    data: chartStats.value.map((stat) => stat.username),
    axisLabel: { color: colors.value.axisText },
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { show: false },
  },
  series: [
    {
      name: seriesName.value,
      type: 'bar' as const,
      data: chartStats.value.map((stat, index) => ({
        value: stat.count,
        itemStyle: { color: barPalette[index % barPalette.length], borderRadius: 4 },
      })),
      label: {
        show: showDataLabels.value,
        position: 'right',
        color: colors.value.text,
        fontWeight: 'bold',
        formatter: ({ value }: { value: unknown }) => `  ${Number(value).toLocaleString()}`,
      },
    },
  ],
}));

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
  <RebasedCard>
    <div class="gl-flex gl-flex-col gl-mb-5">
      <RebasedUserTitle :current-user="props.currentUser" title="Top Interactions" :instance-url="props.instanceUrl" />

      <div class="gl-flex gl-flex-col sm:gl-flex-row gl-flex-wrap gl-gap-5 gl-items-start sm:gl-items-center">
        <select
          v-model="selectedActivity"
          class="gl-w-full sm:gl-w-auto gl-bg-strong gl-text-default gl-rounded-lg gl-h-7 gl-px-4 gl-text-base gl-leading-20 gl-border-0 focus-visible:gl-focus gl-transition-all gl-duration-medium"
        >
          <option value="comments">Comments</option>
          <option value="reviews_received">Reviews Received</option>
          <option value="reviews_given">Reviews Given</option>
        </select>

        <select
          v-model="selectedDimension"
          class="gl-w-full sm:gl-w-auto gl-bg-strong gl-text-default gl-rounded-lg gl-h-7 gl-px-4 gl-text-base gl-leading-20 gl-border-0 focus-visible:gl-focus gl-transition-all gl-duration-medium"
        >
          <option value="all">All Dimensions</option>
          <option value="merge_requests">Your MRs</option>
          <option value="issues">Your Issues</option>
          <option value="epics">Your Epics</option>
        </select>

        <select
          v-model="selectedProject"
          class="gl-w-full sm:gl-w-auto gl-bg-strong gl-text-default gl-rounded-lg gl-h-7 gl-px-4 gl-text-base gl-leading-20 gl-border-0 focus-visible:gl-focus gl-transition-all gl-duration-medium"
        >
          <option v-for="option in projectOptions" :key="option" :value="option">
            {{ option === 'all' ? 'All Projects/Groups' : truncate(option, 40) }}
          </option>
        </select>

        <RebasedToggle v-model="showDataLabels" label="Show Labels" class="gl-w-full sm:gl-w-auto" />
      </div>
    </div>

    <RebasedCard variant="subtle" radius="xl">
      <div class="gl-overflow-x-auto gl-mt-3">
        <div class="gl-min-w-37 sm:gl-min-w-62 lg:gl-min-w-75 gl-min-h-26 sm:gl-min-h-31">
          <CapabilityNotice v-if="epicsUnavailable" capability="epics" />
          <div v-else class="gl-h-48">
            <VChart :theme="theme" :option="barChartOption" autoresize class="gl-w-full gl-h-full" />
          </div>
        </div>
      </div>
      <ul class="gl-grid gl-grid-cols-1 sm:gl-grid-cols-2 md:gl-grid-cols-3 lg:gl-grid-cols-4 gl-gap-3 gl-mt-3">
        <li
          v-for="stat in chartStats"
          :key="stat.username"
          class="gl-flex gl-items-center gl-gap-3 gl-bg-strong gl-p-3 gl-rounded-lg gl-border-1 gl-border-strong hover:bg-(--gl-action-neutral-background-color-hover) gl-transition-colors"
          @mouseenter="showTooltip($event, stat.username)"
          @mouseleave="hideTooltip"
        >
          <RebasedAvatar :entity-name="stat.username" :src="stat.avatarUrl" :size="24" />
          <div class="gl-min-w-0 gl-flex-1">
            <p class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-default gl-truncate">
              {{ truncate(stat.username, 20) }}
            </p>

            <p class="gl-text-xs gl-text-subtle">
              {{ truncate(stat.organization || 'Independent', 20) }}
            </p>
            <p class="gl-text-xs gl-text-subtle">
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
        </li>
      </ul>
    </RebasedCard>

    <div v-if="!epicsUnavailable" class="gl-mt-7 gl-space-y-5">
      <details>
        <summary
          class="gl-flex gl-flex-col sm:gl-flex-row gl-items-start sm:gl-items-center gl-gap-3 gl-p-5 gl-bg-subtle gl-rounded-base gl-cursor-pointer hover:bg-(--gl-action-neutral-background-color-hover) gl-transition-colors"
        >
          <span class="gl-font-bold gl-text-strong">{{ groupedInteractions.title }}</span>
          <span class="gl-text-subtle"> ({{ groupedInteractions.stats.length }} people) </span>
        </summary>
        <ul class="gl-mt-5 gl-space-y-5">
          <li
            v-for="user in groupedInteractions.stats"
            :key="user.username"
            class="gl-p-5 gl-bg-subtle gl-rounded-lg hover:bg-(--gl-action-neutral-background-color-hover) gl-transition-colors"
            @mouseenter="showTooltip($event, user.username)"
            @mouseleave="hideTooltip"
            @focusin="showTooltip($event, user.username)"
            @focusout="hideTooltip"
          >
            <div class="gl-flex gl-flex-col sm:gl-flex-row gl-items-start sm:gl-items-center gl-gap-5">
              <RebasedAvatar :entity-name="user.username" :src="user.avatarUrl" :size="40" />
              <div class="gl-flex-1 gl-min-w-0">
                <div class="gl-flex gl-flex-col sm:gl-flex-row gl-items-start sm:gl-items-center gl-gap-3">
                  <a
                    :href="`${instanceUrl}/${user.username}`"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="gl-text-link hover:gl-underline gl-font-semibold"
                  >
                    @{{ user.username }}
                  </a>
                  <span class="gl-hidden sm:gl-inline gl-text-subtle">•</span>
                  <span class="gl-text-subtle gl-text-base gl-leading-20">{{
                    user.organization || 'Independent'
                  }}</span>
                </div>
                <div class="gl-mt-3 gl-flex gl-items-center gl-gap-3">
                  <span
                    class="gl-px-3 gl-py-2 gl-text-base gl-leading-20 gl-bg-status-neutral gl-text-status-neutral gl-rounded-full"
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
          </li>
        </ul>
      </details>
    </div>

    <UserProfileTooltip
      v-if="tooltipState.userData"
      :show="tooltipState.show"
      :x="tooltipState.x"
      :y="tooltipState.y"
      :username="tooltipState.username"
      :instance-url="instanceUrl"
      v-bind="tooltipState.userData"
    />
  </RebasedCard>
</template>
