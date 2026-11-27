<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { BarChart } from 'echarts/charts';
import { GridComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { computed, ref } from 'vue';
import VChart from 'vue-echarts';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import { asAxisRows } from '../../components/charts';
import { useChart } from '../../components/composables/useChart';
import { useChoice } from '../../components/composables/useChoice';
import type { FormSelectOption } from '../../components/rebased/formSelect';
import RebasedBadge from '../../components/rebased/RebasedBadge.vue';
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
  reciprocity,
  together,
} from './interactions';
import PersonChips from './PersonChips.vue';
import PersonPanel from './PersonPanel.vue';
import ReviewReciprocity from './ReviewReciprocity.vue';
import { usePickedPerson } from './usePickedPerson';

const props = defineProps<Props>();

const { chart, theme } = useChart([BarChart, TitleComponent, TooltipComponent, GridComponent]);

interface Props extends InteractionSources {
  currentUser: string;
  instanceUrl: string;
  capabilities: RunCapabilities;
}

const epicsUnavailable = computed(() => selectedDimension.value === 'epics' && !props.capabilities.epics);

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

const ACTIVITY_COPY: Record<InteractionActivity, { series: string; chartTitle: string }> = {
  comments: {
    series: 'Comments',
    chartTitle: 'Top 10 commenters',
  },
  reviews_received: {
    series: 'Reviews given',
    chartTitle: 'Top reviewers of your merge requests',
  },
  reviews_given: {
    series: 'Merge requests reviewed',
    chartTitle: 'Top authors you reviewed',
  },
};

const selectedActivity = ref<InteractionActivity>('comments');
const copy = computed(() => ACTIVITY_COPY[selectedActivity.value]);

const projectOptions = computed(() => interactionPaths(props, selectedDimension.value));
const selectedProject = useChoice(() => projectOptions.value, 'all');

const projectChoices = computed(() =>
  projectOptions.value.map((option) => ({
    value: option,
    text: option === 'all' ? 'All projects and groups' : truncate(option, 40),
  })),
);

const truncate = (text: string, maxLength: number) => {
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
};

const filter = computed(() => ({ dimension: selectedDimension.value, path: selectedProject.value }));

const interactionStats = computed(() => interactions(props, selectedActivity.value, filter.value, props.currentUser));

const chartStats = computed(() => interactionStats.value.slice(0, RANKED_INTERACTIONS));

const { picked, person, pick } = usePickedPerson(() => interactionStats.value);

const reciprocal = computed(() => reciprocity(props, props.currentUser));

const figuresOf = (username: string) => {
  const tally = together(props, filter.value, props.currentUser, username);

  return [
    { label: 'Comments from them', value: tally.comments },
    { label: 'Reviewed yours', value: tally.reviewsReceived },
    { label: 'You reviewed', value: tally.reviewsGiven },
    { label: 'Conversations', value: tally.conversations },
  ];
};

const blues = computed(() => chart.value.ramp(5, 'blue'));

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
        itemStyle: { ...chart.value.seriesFill(blues.value[index % blues.value.length]), borderRadius: [0, 3, 3, 0] },
      })),
    },
  ],
}));
</script>

<template>
  <RebasedCard variant="unboxed" title="Top interactions">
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
            @click="pick($event.name)"
          />
        </div>
      </div>
    </div>
    <PersonChips
      v-if="!epicsUnavailable"
      :people="interactionStats"
      :ranked="RANKED_INTERACTIONS"
      :picked="picked"
      @pick="pick"
    />

    <PersonPanel
      v-if="person"
      ref="person-panel"
      :username="person.username"
      :instance-url="instanceUrl"
      :figures="figuresOf(person.username)"
    >
      <li v-for="item in person.items" :key="item.webUrl">
        <RebasedCard padding="compact">
          <a
            :href="item.webUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="gl-text-base gl-leading-20 kit-link gl-wrap-break-word gl-font-semibold"
          >
            {{ item.title }}
          </a>
          <div class="gl-mt-2 gl-flex gl-flex-wrap gl-items-center gl-gap-3 gl-text-sm gl-text-subtle">
            <span>{{ pluralize(item.comments, 'comment') }} from @{{ person.username }}</span>
            <RebasedBadge v-if="item.conversation" variant="info">Conversation</RebasedBadge>
          </div>
        </RebasedCard>
      </li>
    </PersonPanel>
  </RebasedCard>
  <ReviewReciprocity :people="reciprocal" />
</template>
