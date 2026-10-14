<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { HeatmapChart } from 'echarts/charts';
import { GridComponent, TitleComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed, ref } from 'vue';
import VChart from 'vue-echarts';
import type { z } from 'zod';
import type { userDetailsOutputSchema } from '~/cli/user_info/user_details_etl';
import { tooltipShell } from '../components/charts';
import { useChartColors, useChartTheme } from '../components/composables/useChartColors';
import { useDarkMode } from '../components/composables/useDarkMode';
import { html } from '../components/tooltip';
import UserAvatar from '../components/UserAvatar.vue';
import UserProfileTooltip from './UserProfileTooltip.vue';

const props = defineProps<Props>();

use([CanvasRenderer, HeatmapChart, TitleComponent, TooltipComponent, GridComponent, VisualMapComponent]);

const isDark = useDarkMode();
const colors = useChartColors();
const theme = useChartTheme();

interface Props {
  currentUser: string;
  instanceUrl: string;
  userDetails: z.infer<typeof userDetailsOutputSchema>;
}

const tooltipState = ref({
  show: false,
  x: 0,
  y: 0,
  username: '',
  userData: null as {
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
  } | null,
});

const showTooltip = (event: MouseEvent | FocusEvent, username: string) => {
  const userData = props.userDetails.users.find((u) => u.username === username);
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

const currentUserStars = computed(() => {
  const user = props.userDetails.users.find((u) => u.username === props.currentUser);
  return new Set(user?.starredProjects.map((p) => p.fullPath) ?? []);
});

const usersWithCommonStars = computed(() => {
  const currentUserProjects = currentUserStars.value;

  return props.userDetails.users
    .filter((user) => user.username !== props.currentUser)
    .map((user) => {
      const commonProjects = user.starredProjects.filter((p) => currentUserProjects.has(p.fullPath));

      return {
        username: user.username,
        avatarUrl: user.avatarUrl,
        organization: user.organization,
        commonProjectsCount: commonProjects.length,
        commonProjects,
      };
    })
    .filter((user) => user.commonProjectsCount > 0)
    .sort((a, b) => b.commonProjectsCount - a.commonProjectsCount);
});

const uniqueProjects = computed(() => {
  const projects = new Set<string>();
  const currentUser = props.userDetails.users.find((u) => u.username === props.currentUser);

  if (currentUser) {
    for (const project of currentUser.starredProjects) {
      projects.add(project.fullPath);
    }
  }

  for (const user of usersWithCommonStars.value) {
    for (const project of user.commonProjects) {
      projects.add(project.fullPath);
    }
  }

  return Array.from(projects);
});

const projectLabels = computed(() => uniqueProjects.value.map((project) => project.split('/').slice(-1)[0]));

const currentUserIndex = computed(() => users.value.indexOf(props.currentUser));

const heatmapData = computed(() =>
  users.value.flatMap((username, userIndex) => {
    const user = props.userDetails.users.find((u) => u.username === username);
    const userStars = new Set(user?.starredProjects.map((p) => p.fullPath) ?? []);

    return uniqueProjects.value.map((project, projectIndex) => ({
      value: [projectIndex, userIndex, userStars.has(project) ? 1 : 0] as [number, number, number],
      ...(userIndex === currentUserIndex.value
        ? { itemStyle: { borderColor: isDark.value ? '#3b82f6' : '#60a5fa', borderWidth: 2 } }
        : {}),
    }));
  }),
);

const chartOption = computed<EChartsOption>(() => ({
  title: {
    text: `${usersWithCommonStars.value.length} Users with Common Starred Projects`,
    left: 'center',
    textStyle: { fontSize: 18, color: colors.value.text },
  },
  tooltip: {
    position: 'top',
    ...tooltipShell(colors.value),
    formatter: (params) => {
      const { value } = Array.isArray(params) ? params[0] : params;
      const [project, user, starred] = value as [number, number, number];
      return html`${users.value[user]} — ${projectLabels.value[project]}:
      ${starred === 1 ? '⭐ Starred' : 'Not starred'}`;
    },
  },
  visualMap: {
    type: 'piecewise',
    orient: 'horizontal',
    left: 'center',
    bottom: 0,
    textStyle: { color: colors.value.axisText },
    pieces: [
      { value: 0, label: 'Not starred', color: isDark.value ? '#1e293b' : '#f1f5f9' },
      { value: 1, label: 'Starred', color: '#3b82f6' },
    ],
  },
  grid: { left: '3%', right: '5%', bottom: '18%', top: 60, containLabel: true },
  xAxis: {
    type: 'category',
    data: projectLabels.value,
    axisLabel: { rotate: 45, color: colors.value.axisText },
    splitArea: { show: false },
  },
  yAxis: {
    type: 'category',
    data: users.value,
    axisLabel: {
      formatter: (username?: string | number) =>
        username === props.currentUser ? `👤 ${username}` : String(username ?? ''),
      color: (username?: string | number) =>
        username === props.currentUser ? colors.value.link : colors.value.axisText,
    },
    splitArea: { show: false },
  },
  series: [
    {
      type: 'heatmap',
      data: heatmapData.value,
      itemStyle: { borderRadius: 2 },
      emphasis: { itemStyle: { shadowBlur: 6, shadowColor: 'rgba(0, 0, 0, 0.3)' } },
    },
  ],
}));

const users = computed(() => [props.currentUser, ...usersWithCommonStars.value.slice(0, 9).map((u) => u.username)]);

const truncate = (text: string, maxLength: number) => {
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
};
</script>

<template>
  <div class="gl-p-5 gl-bg-default gl-rounded-xl gl-border-1 gl-border-default">
    <div class="gl-space-y-5">
      <h2 class="gl-heading-3 gl-mb-0">Starred Projects</h2>
      <div class="gl-bg-subtle gl-p-5 gl-rounded-xl gl-border-1 gl-border-subtle gl-overflow-x-auto">
        <div class="gl-h-62">
          <VChart :theme="theme" :option="chartOption" autoresize class="gl-w-full gl-h-full" />
        </div>

        <div class="-gl-mt-5 gl-px-3">
          <span class="gl-text-base gl-leading-20 gl-text-subtle">
            Out of all of your Merged Requests, Issues, and Epics, at least
            {{ usersWithCommonStars.length }} people have starred the same projects as you!
          </span>
        </div>

        <ul class="gl-mt-5 gl-flex gl-flex-wrap gl-gap-3">
          <li
            v-for="user in usersWithCommonStars.slice(0, 8)"
            :key="user.username"
            class="gl-flex gl-items-center gl-gap-3 gl-bg-strong gl-p-3 gl-rounded-lg gl-border-1 gl-border-strong hover:bg-(--gl-button-default-primary-background-color-hover) gl-transition-colors"
            @mouseenter="showTooltip($event, user.username)"
            @mouseleave="hideTooltip"
          >
            <UserAvatar :username="user.username" :avatar-url="user.avatarUrl" :size="24" />
            <div class="gl-min-w-0">
              <p class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-default gl-truncate">
                {{ truncate(user.username, 20) }}
              </p>
              <p class="gl-text-xs gl-text-subtle">{{ user.commonProjectsCount }} common stars</p>
            </div>
          </li>
        </ul>
      </div>

      <div class="gl-space-y-5">
        <details>
          <summary
            class="gl-flex gl-items-center gl-p-3 gl-bg-subtle gl-rounded-base gl-cursor-pointer hover:bg-(--gl-action-neutral-background-color-hover) gl-transition-colors"
          >
            <span class="gl-font-bold gl-text-strong gl-truncate">Users with Common Interests</span>
            <span class="gl-ml-3 gl-text-subtle gl-flex-shrink-0"> ({{ usersWithCommonStars.length }} people) </span>
          </summary>
          <ul class="gl-mt-5 gl-grid gl-grid-cols-1 sm:gl-grid-cols-2 gl-gap-5">
            <li
              v-for="user in usersWithCommonStars"
              :key="user.username"
              class="gl-p-5 gl-bg-subtle gl-rounded-lg hover:bg-(--gl-action-neutral-background-color-hover) gl-transition-colors"
              @mouseenter="showTooltip($event, user.username)"
              @mouseleave="hideTooltip"
              @focusin="showTooltip($event, user.username)"
              @focusout="hideTooltip"
            >
              <div class="gl-flex gl-items-start gl-gap-4">
                <UserAvatar
                  :username="user.username"
                  :avatar-url="user.avatarUrl"
                  :size="40"
                  class="gl-flex-shrink-0"
                />
                <div class="gl-flex-1 gl-min-w-0">
                  <div class="gl-flex gl-flex-wrap gl-items-center gl-gap-3">
                    <a
                      :href="`${props.instanceUrl}/${user.username}`"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="gl-text-link hover:gl-underline gl-font-semibold gl-truncate"
                    >
                      @{{ user.username }}
                    </a>
                    <span class="gl-text-subtle">•</span>
                    <span class="gl-text-subtle gl-truncate">{{ user.organization || 'Independent' }}</span>
                  </div>
                  <div class="gl-mt-3 gl-flex gl-flex-wrap gl-gap-3">
                    <span
                      class="gl-px-3 gl-py-2 gl-text-base gl-leading-20 gl-bg-status-neutral gl-text-status-neutral gl-rounded-full"
                    >
                      {{ user.commonProjectsCount }} common stars
                    </span>
                  </div>
                  <div class="gl-mt-3">
                    <p class="gl-text-base gl-leading-20 gl-text-subtle">Common projects:</p>
                    <div class="gl-mt-2 gl-flex gl-flex-wrap gl-gap-2">
                      <a
                        v-for="project in user.commonProjects.slice(0, 3)"
                        :key="project.fullPath"
                        :href="`${props.instanceUrl}/${project.fullPath}`"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="gl-text-sm gl-leading-16 gl-px-3 gl-py-1 gl-bg-strong gl-text-default gl-rounded-base hover:bg-(--gl-button-default-primary-background-color-hover) gl-transition-colors gl-truncate gl-max-w-26"
                      >
                        {{ project.name }}
                      </a>
                      <span
                        v-if="user.commonProjects.length > 3"
                        class="gl-text-sm gl-leading-16 gl-px-3 gl-py-1 gl-bg-strong gl-text-default gl-rounded-base"
                      >
                        +{{ user.commonProjects.length - 3 }} more
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </li>
          </ul>
        </details>
      </div>
    </div>

    <UserProfileTooltip
      v-if="tooltipState.userData"
      :show="tooltipState.show"
      :x="tooltipState.x"
      :y="tooltipState.y"
      :username="tooltipState.username"
      :instance-url="props.instanceUrl"
      v-bind="tooltipState.userData"
    />
  </div>
</template>
