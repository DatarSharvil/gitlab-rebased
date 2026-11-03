<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { BarChart } from 'echarts/charts';
import { GridComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { computed, nextTick, ref } from 'vue';
import VChart from 'vue-echarts';
import type { z } from 'zod';
import type { userDetailsOutputSchema } from '~/cli/user_info/user_schema';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import { asAxisRows } from '../../components/charts';
import { useChart } from '../../components/composables/useChart';
import { useChoice } from '../../components/composables/useChoice';
import type { FormSelectOption } from '../../components/rebased/formSelect';
import RebasedAvatar from '../../components/rebased/RebasedAvatar.vue';
import RebasedBadge from '../../components/rebased/RebasedBadge.vue';
import RebasedButton from '../../components/rebased/RebasedButton.vue';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import RebasedFormSelect from '../../components/rebased/RebasedFormSelect.vue';
import { html } from '../../components/tooltip';
import { pluralize } from '../../components/utils';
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

const { colors, theme } = useChart([BarChart, TitleComponent, TooltipComponent, GridComponent]);

interface Props extends InteractionSources {
  currentUser: string;
  instanceUrl: string;
  userDetails: z.infer<typeof userDetailsOutputSchema>;
  capabilities: RunCapabilities;
}

const epicsUnavailable = computed(() => selectedDimension.value === 'epics' && !props.capabilities.epics);

type UserData = Props['userDetails']['users'][number];

const tooltipState = ref<{ show: boolean; x: number; y: number; userData?: UserData }>({ show: false, x: 0, y: 0 });

const showTooltip = (event: MouseEvent | FocusEvent, username: string) => {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  tooltipState.value = {
    show: true,
    x: event instanceof MouseEvent ? event.clientX : box.left + box.width / 2,
    y: event instanceof MouseEvent ? event.clientY : box.bottom,
    userData: userDetailsMap.value.get(username),
  };
};

const hideTooltip = () => {
  tooltipState.value.show = false;
};

const ACTIVITIES: FormSelectOption<InteractionActivity>[] = [
  { value: 'comments', text: 'Comments' },
  { value: 'reviews_received', text: 'Reviews received' },
  { value: 'reviews_given', text: 'Reviews given' },
];

const DIMENSIONS: FormSelectOption<InteractionDimension>[] = [
  { value: 'all', text: 'All dimensions' },
  { value: 'authored_merge_requests', text: 'Merge requests you authored' },
  { value: 'reviewed_merge_requests', text: 'Merge requests you reviewed' },
  { value: 'issues', text: 'Your issues' },
  { value: 'epics', text: 'Your epics' },
];

const selectedDimension = ref<InteractionDimension>('all');

const DIMENSION_SUBTITLES: Record<InteractionDimension, string> = {
  all: 'across all dimensions',
  authored_merge_requests: 'on merge requests you authored',
  reviewed_merge_requests: 'on merge requests you reviewed',
  issues: 'on your issues',
  epics: 'on your epics',
};

const ACTIVITY_COPY: Record<
  InteractionActivity,
  { nouns: readonly [string, string]; series: string; chartTitle: string; listTitle: string }
> = {
  comments: {
    nouns: ['comment', 'comments'],
    series: 'Comments',
    chartTitle: 'Top 10 commenters',
    listTitle: 'People who commented',
  },
  reviews_received: {
    nouns: ['review given', 'reviews given'],
    series: 'Reviews given',
    chartTitle: 'Top reviewers of your merge requests',
    listTitle: 'People who reviewed your work',
  },
  reviews_given: {
    nouns: ['merge request reviewed', 'merge requests reviewed'],
    series: 'Merge requests reviewed',
    chartTitle: 'Top authors you reviewed',
    listTitle: 'People whose work you reviewed',
  },
};

const selectedActivity = ref<InteractionActivity>('comments');
const copy = computed(() => ACTIVITY_COPY[selectedActivity.value]);
const activityCount = (count: number): string => pluralize(count, ...copy.value.nouns);

const projectOptions = computed(() => interactionPaths(props, selectedDimension.value));
const selectedProject = useChoice(() => projectOptions.value, 'all');

const projectChoices = computed(() =>
  projectOptions.value.map((option) => ({
    value: option,
    text: option === 'all' ? 'All projects and groups' : truncate(option, 40),
  })),
);

const userDetailsMap = computed(() => new Map(props.userDetails.users.map((user) => [user.username, user])));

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

const selected = useChoice<string | null>(
  () => [null, ...interactionStats.value.map(({ username }) => username)],
  null,
);
const selectedPerson = computed(() => interactionStats.value.find((stat) => stat.username === selected.value));
const workPanel = ref<HTMLElement | null>(null);

const select = async (username: string) => {
  selected.value = selected.value === username ? null : username;
  await nextTick();
  workPanel.value?.focus();
};

const barChartOption = computed<EChartsOption>(() => ({
  title: {
    text: copy.value.chartTitle,
    left: 'center',
    textStyle: { fontSize: 18 },
  },
  tooltip: {
    trigger: 'axis',
    axisPointer: { type: 'shadow' },
    formatter: (params) => {
      const rows = asAxisRows(params);
      return html`${rows[0].axisValueLabel ?? ''}<br />${copy.value.series}: ${Number(rows[0].value).toLocaleString()}`;
    },
  },
  grid: { left: '3%', right: '8%', bottom: '3%', top: 60, containLabel: true },
  xAxis: {
    type: 'value',
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { lineStyle: { type: 'dashed' } },
  },
  yAxis: {
    type: 'category',
    // echarts starts a category axis at the bottom; this is a leaderboard, so the first is the top.
    inverse: true,
    data: chartStats.value.map((stat) => stat.username),
    axisLine: { show: false },
    axisTick: { show: false },
  },
  series: [
    {
      name: copy.value.series,
      type: 'bar' as const,
      data: chartStats.value.map((stat, index) => ({
        value: stat.count,
        itemStyle: {
          color: colors.value.sequential.blue[index % colors.value.sequential.blue.length],
          borderRadius: 4,
        },
      })),
    },
  ],
}));

const listTitle = computed(() => {
  const projectFilter = selectedProject.value === 'all' ? '' : ` in ${selectedProject.value}`;

  return `${copy.value.listTitle} ${DIMENSION_SUBTITLES[selectedDimension.value]}${projectFilter}`;
});
</script>

<template>
  <RebasedCard title="Top interactions">
    <template #filters>
      <RebasedFormSelect
        v-model="selectedActivity"
        label="Activity"
        :options="ACTIVITIES"
        class="gl-w-full sm:gl-w-auto"
      />

      <RebasedFormSelect
        v-model="selectedDimension"
        label="Dimension"
        :options="DIMENSIONS"
        class="gl-w-full sm:gl-w-auto"
      />

      <RebasedFormSelect
        v-model="selectedProject"
        label="Project or group"
        :options="projectChoices"
        class="gl-w-full sm:gl-w-auto"
      />
    </template>

    <div class="gl-overflow-x-auto gl-mt-3">
      <div class="gl-min-w-37 sm:gl-min-w-62 lg:gl-min-w-75 gl-min-h-26 sm:gl-min-h-31">
        <CapabilityNotice v-if="epicsUnavailable" capability="epics" />
        <div v-else class="gl-h-48">
          <VChart
            :theme="theme"
            :option="barChartOption"
            autoresize
            class="gl-w-full gl-h-full"
            @click="select($event.name)"
          />
        </div>
      </div>
    </div>
    <ul class="gl-grid gl-grid-cols-1 sm:gl-grid-cols-2 md:gl-grid-cols-3 lg:gl-grid-cols-4 gl-gap-3 gl-mt-3">
      <li
        v-for="stat in chartStats"
        :key="stat.username"
        class="gl-flex gl-items-center gl-gap-3 gl-bg-subtle gl-p-3 gl-rounded-lg gl-border-1 gl-border-subtle hover:bg-(--gl-action-neutral-background-color-hover) gl-transition-colors"
        @mouseenter="showTooltip($event, stat.username)"
        @mouseleave="hideTooltip"
      >
        <button
          type="button"
          class="gl-flex gl-flex-1 gl-items-center gl-gap-3 gl-min-w-0 gl-text-left focus-visible:gl-focus"
          :aria-pressed="selected === stat.username"
          @click="select(stat.username)"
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
              {{ activityCount(stat.count) }}
            </p>
            <p class="gl-text-xs gl-text-subtle">{{ pluralize(stat.items.length, 'item') }} together</p>
          </div>
        </button>
      </li>
    </ul>

    <section v-if="selectedPerson" ref="workPanel" tabindex="-1" class="gl-mt-5 focus-visible:gl-focus">
      <h3 class="gl-heading-4">Work with @{{ selectedPerson.username }}</h3>
      <ul class="gl-max-h-48 gl-overflow-y-auto gl-space-y-3">
        <li v-for="item in selectedPerson.items" :key="item.webUrl">
          <RebasedCard variant="subtle" padding="compact">
            <a
              :href="item.webUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="gl-text-base gl-leading-20 gl-text-link hover:gl-underline gl-wrap-break-word gl-font-semibold"
            >
              {{ item.title }}
            </a>
            <div class="gl-mt-2 gl-flex gl-flex-wrap gl-items-center gl-gap-3 gl-text-sm gl-text-subtle">
              <span>{{ pluralize(item.comments, 'comment') }} from @{{ selectedPerson.username }}</span>
              <RebasedBadge v-if="item.conversation" variant="info">Conversation</RebasedBadge>
            </div>
          </RebasedCard>
        </li>
      </ul>
    </section>

    <details v-if="!epicsUnavailable" class="gl-mt-7 gl-border-1 gl-border-default gl-rounded-lg">
      <summary
        class="gl-flex gl-flex-col sm:gl-flex-row gl-items-start sm:gl-items-center gl-gap-3 gl-p-3 gl-action-neutral-colors gl-rounded-lg gl-text-base gl-leading-20 gl-cursor-pointer focus-visible:gl-focus gl-transition-colors"
      >
        <span class="gl-font-semibold gl-text-strong">{{ listTitle }}</span>
        <span class="gl-text-subtle"> ({{ pluralize(interactionStats.length, 'person', 'people') }}) </span>
      </summary>
      <ul class="gl-p-3 gl-space-y-3">
        <li
          v-for="user in interactionStats"
          :key="user.username"
          class="gl-p-3 gl-bg-subtle gl-rounded-lg hover:bg-(--gl-action-neutral-background-color-hover) gl-transition-colors"
          @mouseenter="showTooltip($event, user.username)"
          @mouseleave="hideTooltip"
          @focusin="showTooltip($event, user.username)"
          @focusout="hideTooltip"
        >
          <div class="gl-flex gl-flex-col sm:gl-flex-row gl-items-start sm:gl-items-center gl-gap-3">
            <RebasedAvatar :entity-name="user.username" :src="user.avatarUrl" :size="32" />
            <div class="gl-flex-1 gl-min-w-0">
              <div
                class="gl-flex gl-flex-col sm:gl-flex-row gl-items-start sm:gl-items-center gl-gap-2 gl-text-base gl-leading-20"
              >
                <a
                  :href="`${instanceUrl}/${user.username}`"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="gl-text-link hover:gl-underline gl-font-semibold"
                >
                  @{{ user.username }}
                </a>
                <span class="gl-hidden sm:gl-inline gl-text-subtle">•</span>
                <span class="gl-text-subtle">{{ user.organization || 'Independent' }}</span>
              </div>
              <div class="gl-mt-2 gl-flex gl-items-center gl-gap-3">
                <RebasedBadge>
                  {{ activityCount(user.count) }}
                </RebasedBadge>
                <RebasedButton
                  size="small"
                  category="tertiary"
                  :selected="selected === user.username"
                  :aria-pressed="selected === user.username"
                  @click="select(user.username)"
                >
                  {{ pluralize(user.items.length, 'item') }}
                  together
                </RebasedButton>
              </div>
            </div>
          </div>
        </li>
      </ul>
    </details>

    <UserProfileTooltip
      v-if="tooltipState.userData"
      :show="tooltipState.show"
      :x="tooltipState.x"
      :y="tooltipState.y"
      v-bind="tooltipState.userData"
    />
  </RebasedCard>
</template>
