<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { BarChart } from 'echarts/charts';
import { GridComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { computed, nextTick, ref } from 'vue';
import VChart from 'vue-echarts';
import type { z } from 'zod';
import type { userDetailsOutputSchema } from '~/cli/user_info/user_schema';
import type { RunCapabilities } from '~/shared/capabilities';
import { asAxisRows } from '../../components/charts';
import { useChart } from '../../components/composables/useChart';
import { useChoice } from '../../components/composables/useChoice';
import RebasedAvatar from '../../components/rebased/RebasedAvatar.vue';
import RebasedBadge from '../../components/rebased/RebasedBadge.vue';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import RebasedSegmentedControl from '../../components/rebased/RebasedSegmentedControl.vue';
import { html } from '../../components/tooltip';
import { pluralize } from '../../components/utils';
import { useRecordFilter } from '../useRecordFilter';
import MergeRequestList from './MergeRequestList.vue';
import { lastMerged, variant } from './prototype574';
import {
  type CommittedMergeRequest,
  commitCollaborators,
  type MergeRequestRole,
  RANKED_COLLABORATORS,
} from './mrCollaborators';
import { useIsMobile } from './useIsMobile';

const props = defineProps<Props>();

const { colors, theme } = useChart([BarChart, TitleComponent, TooltipComponent, GridComponent]);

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

const everyone = ref(false);
const chips = computed(() => (everyone.value ? collaborators.value : ranked.value));
const selected = useChoice<string | null>(() => [null, ...collaborators.value.map(({ username }) => username)], null);
const selectedPerson = computed(() => collaborators.value.find((person) => person.username === selected.value));
const personPanel = ref<HTMLElement | null>(null);

const select = async (username: string) => {
  selected.value = selected.value === username ? null : username;
  await nextTick();
  personPanel.value?.focus();
};

const merged = (mrs: { mergedAt?: string | null }[]) => mrs.filter(({ mergedAt }) => mergedAt).length;

const ROLE_COPY: Record<MergeRequestRole, { description: (people: number) => string; chartTitle: string }> = {
  authored: {
    description: (people) => `${people} people have contributed commits to merge requests you authored.
      This shows everyone who committed directly to your merge requests, helping you identify your closest code collaborators.`,
    chartTitle: 'Top contributors to your merge requests',
  },
  reviewed: {
    description: (people) => `${people} people have authored or contributed to merge requests you reviewed.
      This shows the developers whose code you've helped improve through code review.`,
    chartTitle: "Top developers you've reviewed",
  },
  assigned: {
    description: (people) => `${people} people have contributed to merge requests assigned to you.
      This shows everyone who committed to merge requests you were responsible for.`,
    chartTitle: 'Top contributors to assigned merge requests',
  },
};

const copy = computed(() => ROLE_COPY[role.value]);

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
    color: [colors.value.hue.blue],
    title: { text: copy.value.chartTitle, left: 'center', textStyle: { fontSize: 18 } },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const rows = asAxisRows(params);
        return html`${rows[0].axisValueLabel ?? ''}: ${Number(rows[0].value)} commits`;
      },
    },
    grid: { left: '3%', right: '5%', bottom: isMobile.value ? '5%' : variant.value === 'C' ? 24 : 90, top: 60, containLabel: true },
    xAxis: isMobile.value ? commitAxis : collaboratorAxis,
    yAxis: isMobile.value ? collaboratorAxis : commitAxis,
    series: [
      {
        name: 'Commits',
        type: 'bar' as const,
        itemStyle: { borderRadius: 4 },
        data: ranked.value.map((c) => c.commitCount),
      },
    ],
  };
});

</script>

<template>
  <RebasedCard title="Merge request collaborators">
    <template #filters>
      <RebasedSegmentedControl
        v-model="role"
        :options="roleOptions"
        look="joined"
        class="gl-w-full sm:gl-w-auto gl-overflow-x-auto"
      />
    </template>

    <p v-if="variant !== 'C'" class="gl-text-base gl-leading-20 gl-text-default gl-mb-5">
      {{ copy.description(collaborators.length) }}
    </p>

    <div class="-gl-mx-4 sm:gl-mx-0 gl-h-31 sm:gl-h-48">
      <VChart
        :theme="theme"
        :option="barChartOption"
        autoresize
        class="gl-w-full gl-h-full"
        @click="variant === 'C' && select($event.name)"
      />
    </div>

    <!-- A: tile as today, organization line → last merged -->
    <div
      v-if="variant === 'A'"
      class="gl-mt-5 gl-grid gl-grid-cols-1 sm:gl-grid-cols-2 md:gl-grid-cols-3 lg:gl-grid-cols-4 gl-gap-3"
    >
      <div
        v-for="collaborator in ranked"
        :key="collaborator.username"
        class="gl-flex gl-items-center gl-gap-3 gl-bg-subtle gl-p-3 gl-rounded-lg gl-border-1 gl-border-subtle hover:bg-(--gl-action-neutral-background-color-hover) gl-transition-colors"
      >
        <RebasedAvatar :entity-name="collaborator.username" :size="24" />
        <div class="gl-min-w-0 gl-flex-1">
          <p class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-default gl-truncate">
            {{ collaborator.username }}
          </p>
          <p class="gl-text-xs gl-text-subtle">
            {{ pluralize(collaborator.commitCount, 'commit') }} in
            {{ pluralize(collaborator.mergeRequests.length, 'merge request') }}
          </p>
          <p v-if="lastMerged(collaborator.mergeRequests)" class="gl-text-xs gl-text-subtle gl-truncate">
            Last merged {{ lastMerged(collaborator.mergeRequests) }}
          </p>
        </div>
      </div>
    </div>

    <!-- B: numbers on every tile -->
    <div v-else-if="variant === 'B'" class="gl-mt-5 gl-grid gl-grid-cols-1 sm:gl-grid-cols-2 lg:gl-grid-cols-3 gl-gap-3">
      <div
        v-for="collaborator in ranked"
        :key="collaborator.username"
        class="gl-bg-subtle gl-p-3 gl-rounded-lg gl-border-1 gl-border-subtle"
      >
        <div class="gl-flex gl-items-center gl-gap-3 gl-mb-3">
          <RebasedAvatar :entity-name="collaborator.username" :size="32" />
          <p class="gl-text-base gl-leading-20 gl-font-semibold gl-text-default gl-truncate gl-min-w-0">
            @{{ collaborator.username }}
          </p>
        </div>
        <dl class="gl-grid gl-grid-cols-3 gl-gap-2 gl-text-center">
          <div>
            <dd class="gl-text-lg gl-font-bold gl-text-strong gl-m-0">{{ collaborator.commitCount }}</dd>
            <dt class="gl-text-xs gl-text-subtle">Commits</dt>
          </div>
          <div>
            <dd class="gl-text-lg gl-font-bold gl-text-strong gl-m-0">{{ collaborator.mergeRequests.length }}</dd>
            <dt class="gl-text-xs gl-text-subtle">Merge requests</dt>
          </div>
          <div>
            <dd class="gl-text-lg gl-font-bold gl-text-strong gl-m-0">
              {{ lastMerged(collaborator.mergeRequests) ?? '—' }}
            </dd>
            <dt class="gl-text-xs gl-text-subtle">Last merged</dt>
          </div>
        </dl>
      </div>
    </div>

    <!-- C: chips like Top interactions; a bar or a chip opens the person panel, which replaces the lists -->
    <template v-else>
      <ul class="gl-mt-3 gl-flex gl-flex-wrap gl-gap-2">
        <li v-for="collaborator in chips" :key="collaborator.username">
          <button
            type="button"
            class="gl-flex gl-items-center gl-gap-2 gl-rounded-full gl-border-1 gl-border-subtle gl-bg-subtle gl-py-1 gl-pl-1 gl-pr-3 hover:bg-(--gl-action-neutral-background-color-hover) focus-visible:gl-focus"
            :class="selected === collaborator.username ? 'gl-border-blue-500' : ''"
            :aria-pressed="selected === collaborator.username"
            @click="select(collaborator.username)"
          >
            <RebasedAvatar :entity-name="collaborator.username" :size="24" />
            <span class="gl-text-sm gl-font-semibold gl-text-default">{{ collaborator.username }}</span>
            <RebasedBadge>{{ collaborator.commitCount }}</RebasedBadge>
          </button>
        </li>
        <li v-if="!everyone && collaborators.length > ranked.length">
          <button
            type="button"
            class="gl-flex gl-items-center gl-rounded-full gl-border-1 gl-border-subtle gl-py-1 gl-px-3 gl-text-sm gl-font-semibold gl-text-link hover:bg-(--gl-action-neutral-background-color-hover) focus-visible:gl-focus"
            @click="everyone = true"
          >
            + {{ collaborators.length - ranked.length }} more
          </button>
        </li>
      </ul>

      <section
        v-if="selectedPerson"
        ref="personPanel"
        tabindex="-1"
        class="gl-mt-5 gl-grid gl-grid-cols-1 md:gl-grid-cols-[16rem_1fr] gl-gap-5 focus-visible:gl-focus"
      >
        <div class="gl-flex gl-flex-col gl-items-center gl-gap-3 gl-bg-subtle gl-rounded-lg gl-p-5 gl-text-center">
          <RebasedAvatar :entity-name="selectedPerson.username" :size="64" />
          <a
            :href="`${instanceUrl}/${selectedPerson.username}`"
            target="_blank"
            rel="noopener noreferrer"
            class="gl-heading-4 gl-text-link hover:gl-underline gl-m-0"
          >
            @{{ selectedPerson.username }}
          </a>
          <dl class="gl-grid gl-grid-cols-2 gl-gap-3 gl-w-full">
            <div
              v-for="[label, value] in [
                ['Commits', selectedPerson.commitCount],
                ['Merge requests', selectedPerson.mergeRequests.length],
                ['Merged', merged(selectedPerson.mergeRequests)],
                ['Last merged', lastMerged(selectedPerson.mergeRequests) ?? '—'],
              ]"
              :key="label"
            >
              <dd class="gl-text-size-h2 gl-font-bold gl-text-strong gl-m-0">{{ value }}</dd>
              <dt class="gl-text-xs gl-text-subtle">{{ label }}</dt>
            </div>
          </dl>
        </div>
        <ul class="gl-max-h-62 gl-overflow-y-auto gl-space-y-3">
          <li v-for="mr in selectedPerson.mergeRequests" :key="mr.webUrl">
            <RebasedCard variant="subtle" padding="compact">
              <a
                :href="mr.webUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="gl-text-base gl-leading-20 gl-text-link hover:gl-underline gl-wrap-break-word gl-font-semibold"
              >
                {{ mr.title }}
              </a>
              <div class="gl-mt-2 gl-flex gl-flex-wrap gl-items-center gl-gap-3 gl-text-sm gl-text-subtle">
                <span>{{ mr.mergedAt ? `Merged ${lastMerged([mr])}` : 'Not merged' }}</span>
                <template v-if="capabilities.diffStats">
                  <span>•</span>
                  <span class="gl-text-success">+{{ mr.totalLinesAdded }}</span>
                  <span class="gl-text-danger">-{{ mr.totalLinesDeleted }}</span>
                </template>
              </div>
            </RebasedCard>
          </li>
        </ul>
      </section>
    </template>

    <div v-if="variant !== 'C'" class="gl-mt-5 gl-space-y-2">
      <MergeRequestList
        v-for="collaborator in ranked"
        :key="collaborator.username"
        :title="
          (role === 'reviewed'
            ? `Merge requests authored by ${collaborator.username}`
            : `Merge requests with contributions from ${collaborator.username}`
        )
        "
        :instance-url="props.instanceUrl"
        :merge-requests="collaborator.mergeRequests"
        :capabilities="capabilities"
      />
    </div>
  </RebasedCard>
</template>
