<script setup lang="ts">
import { computed, ref } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../components/CapabilityNotice.vue';
import { useShowing } from '../components/composables/useShowing';
import CountUp from '../components/countup/CountUp.vue';
import SegmentedControl from '../components/SegmentedControl.vue';
import ToggleSwitch from '../components/ToggleSwitch.vue';
import UserTitle from '../components/UserTitle.vue';
import { type EpicBuckets, type IssueBuckets, withheld } from '../projections/population';
import {
  type Assignment,
  byPath,
  type FilterType,
  filterOptions,
  isIssue,
  itemTotals,
  matchingFilter,
  type PrivateStatsEpic,
  type PrivateStatsIssue,
  type PublicStatsEpic,
  type PublicStatsIssue,
  type StatsItem,
  privateSummary as summarisePrivate,
  topLabels,
} from './issueEpicStats';

type IssueType = 'assigned' | 'authored';

const props = defineProps<{
  instanceUrl: string;
  currentUser: string;
  issues: IssueBuckets<PublicStatsIssue, PrivateStatsIssue>;
  epics: EpicBuckets<PublicStatsEpic, PrivateStatsEpic>;
  capabilities: RunCapabilities;
}>();

const ROLE: Record<IssueType, Assignment> = { assigned: 'Assigned', authored: 'Authored' };

const ITEM_TYPES = [
  { value: 'issues', label: 'Issues' },
  { value: 'epics', label: 'Epics' },
] as const;

const ROLES = [
  { value: 'authored', label: 'Authored' },
  { value: 'assigned', label: 'Assigned' },
] as const;

const selectedType = ref<IssueType>('authored');
const selectedItemType = ref<'issues' | 'epics'>('issues');
const selectedFilter = ref<string>('');
const filterType = ref<FilterType>('month');
const isItemOpen = ref<boolean>(false);

const epicsUnavailable = computed(() => selectedItemType.value === 'epics' && !props.capabilities.epics);

const handleItemToggle = (event: Event) => {
  isItemOpen.value = (event.target as HTMLDetailsElement).open;
};

const showing = useShowing();
const { includePrivate } = showing;

const inRole = (item: StatsItem): boolean =>
  ('issueTypes' in item ? item.issueTypes : item.epicTypes).includes(ROLE[selectedType.value]);

const currentStats = computed<StatsItem[]>(() =>
  selectedItemType.value === 'issues'
    ? showing.of(props.issues).filter(inRole)
    : showing.of(props.epics).filter(inRole),
);

const hasPrivateItems = computed(() =>
  selectedItemType.value === 'issues' ? withheld(props.issues, inRole) > 0 : withheld(props.epics, inRole) > 0,
);

const items = computed(() => matchingFilter(currentStats.value, filterType.value, selectedFilter.value));

const options = computed(() => filterOptions(currentStats.value, filterType.value));

const stats = computed(() => itemTotals(items.value));

const labelTally = computed(() => topLabels(items.value));

const busiestLabel = computed(() => labelTally.value[0]?.[1] ?? 0);

const groupedItems = computed(() => byPath(items.value));

const privateSummary = computed(() => summarisePrivate(items.value));
</script>

<template>
  <div
    class="gl-card gl-p-6 gl-bg-default gl-rounded-xl gl-border-1 gl-border-default gl-flex gl-flex-col gl-min-h-0 gl-h-full"
  >
    <div class="gl-flex-none gl-space-y-6">
      <div class="gl-flex gl-flex-col gl-gap-5">
        <UserTitle title="Issues & Epics" :instance-url="props.instanceUrl" :current-user="props.currentUser" />
        <div class="gl-flex gl-flex-wrap gl-gap-4 gl-items-center">
          <SegmentedControl v-model="selectedItemType" :options="ITEM_TYPES" look="joined" />

          <SegmentedControl v-model="selectedType" :options="ROLES" look="joined" />

          <div class="gl-flex gl-flex-wrap gl-gap-3">
            <select
              v-model="filterType"
              class="gl-bg-strong gl-text-default gl-rounded-lg gl-px-4 gl-py-3 gl-text-base gl-leading-20 gl-min-w-13 gl-border-0 focus-visible:gl-focus gl-transition-all gl-duration-medium"
              :disabled="selectedItemType === 'epics'"
            >
              <option value="month">Month</option>
              <option value="milestone">Milestone</option>
              <option v-if="capabilities.issueWeight" value="weight">Weight</option>
            </select>
            <select
              v-model="selectedFilter"
              class="gl-bg-strong gl-text-default gl-rounded-lg gl-px-4 gl-py-3 gl-text-base gl-leading-20 gl-min-w-15 gl-border-0 focus-visible:gl-focus gl-transition-all gl-duration-medium"
            >
              <option value="">All</option>
              <option v-for="option in options" :key="option" :value="option">
                {{ option }}
              </option>
            </select>
          </div>

          <ToggleSwitch v-if="hasPrivateItems" v-model="includePrivate" label="Include Private" />
        </div>
      </div>

      <template v-if="!epicsUnavailable">
        <div class="gl-grid gl-grid-cols-3 gl-gap-5">
          <div
            class="stat-card gl-p-5 gl-bg-subtle gl-rounded-lg gl-text-center gl-border-1 gl-border-default hover:gl-border-strong hover:gl-shadow-lg hover:-gl-translate-y-2 gl-transition-all gl-duration-[300ms]"
          >
            <h3 class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-uppercase gl-tracking-wide">
              {{ selectedItemType.charAt(0).toUpperCase() + selectedItemType.slice(1) }}
            </h3>
            <p
              class="gl-mt-3 gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong gl-flex gl-justify-center gl-items-center"
            >
              <CountUp :end-val="stats.totalItems" :duration="2" />
            </p>
          </div>
          <div
            class="stat-card gl-p-5 gl-bg-subtle gl-rounded-lg gl-text-center gl-border-1 gl-border-default hover:gl-border-strong hover:gl-shadow-lg hover:-gl-translate-y-2 gl-transition-all gl-duration-[300ms]"
          >
            <h3 class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-uppercase gl-tracking-wide">
              Comments
            </h3>
            <p
              class="gl-mt-3 gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong gl-flex gl-justify-center gl-items-center"
            >
              <CountUp :end-val="stats.totalComments" :duration="2" />
            </p>
          </div>
          <div
            class="stat-card gl-p-5 gl-bg-subtle gl-rounded-lg gl-text-center gl-border-1 gl-border-default hover:gl-border-strong hover:gl-shadow-lg hover:-gl-translate-y-2 gl-transition-all gl-duration-[300ms]"
          >
            <h3 class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-uppercase gl-tracking-wide">
              Projects
            </h3>
            <p
              class="gl-mt-3 gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong gl-flex gl-justify-center gl-items-center"
            >
              <CountUp :end-val="stats.projectCount" :duration="2" />
            </p>
          </div>
        </div>

        <div class="gl-grid gl-grid-cols-1 md:gl-grid-cols-2 gl-gap-5">
          <div class="gl-p-5 gl-bg-subtle gl-rounded-lg gl-border-1 gl-border-default">
            <h3 class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-uppercase gl-tracking-wide gl-mb-5">
              State Distribution
            </h3>
            <div class="gl-space-y-4">
              <div
                v-for="(count, state) in stats.stateCount"
                :key="state"
                class="gl-flex gl-items-center gl-justify-between"
              >
                <span class="gl-text-base gl-leading-20 gl-text-default">{{ state }}</span>
                <div class="gl-flex gl-items-center gl-gap-3">
                  <div class="gl-w-15 gl-bg-strong gl-rounded-full gl-h-3">
                    <div
                      class="gl-h-3 gl-rounded-full gl-transition-all gl-duration-slow"
                      :class="{
                        'bg-(--gl-status-success-icon-color)': state === 'opened',
                        'bg-(--gl-status-danger-icon-color)': state === 'closed',
                        'bg-(--gl-status-brand-icon-color)': state === 'merged',
                      }"
                      :style="`width: ${(count / stats.totalItems) * 100}%`"
                    ></div>
                  </div>
                  <span
                    class="gl-text-base gl-leading-20 gl-font-semibold gl-text-default gl-flex gl-items-center gl-tabular-nums"
                  >
                    <CountUp :end-val="count" :duration="2" />
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div class="gl-p-5 gl-bg-subtle gl-rounded-lg gl-border-1 gl-border-default">
            <h3 class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-uppercase gl-tracking-wide gl-mb-5">
              Additional Stats
            </h3>
            <div class="gl-space-y-5">
              <div v-if="selectedItemType === 'issues'" class="gl-flex gl-justify-between gl-items-center">
                <span class="gl-text-base gl-leading-20 gl-text-default">Total Weight</span>
                <CapabilityNotice v-if="!capabilities.issueWeight" capability="issueWeight" layout="inline" />
                <span
                  v-else
                  class="gl-text-base gl-leading-20 gl-font-semibold gl-text-strong gl-flex gl-items-center gl-tabular-nums"
                >
                  <CountUp :end-val="stats.totalWeight" :duration="2" />
                </span>
              </div>
              <div v-if="selectedItemType === 'issues'" class="gl-flex gl-justify-between gl-items-center">
                <span class="gl-text-base gl-leading-20 gl-text-default">Blocking Issues</span>
                <CapabilityNotice v-if="!capabilities.issueBlocking" capability="issueBlocking" layout="inline" />
                <span
                  v-else
                  class="gl-text-base gl-leading-20 gl-font-semibold gl-text-strong gl-flex gl-items-center gl-tabular-nums"
                >
                  <CountUp :end-val="stats.blockingIssuesCount" :duration="2" />
                </span>
              </div>
            </div>
          </div>
        </div>

        <div class="gl-p-5 gl-bg-subtle gl-rounded-lg gl-border-1 gl-border-default">
          <h3 class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-uppercase gl-tracking-wide gl-mb-5">
            Top Labels
          </h3>
          <div class="gl-space-y-4">
            <div v-for="[label, count] in labelTally" :key="label" class="gl-flex gl-items-center gl-justify-between">
              <span class="gl-text-base gl-leading-20 gl-text-default gl-truncate gl-max-w-26">{{ label }}</span>
              <div class="gl-flex gl-items-center gl-gap-3">
                <div class="gl-w-15 gl-bg-strong gl-rounded-full gl-h-3">
                  <div
                    class="bg-(--gl-status-success-icon-color) gl-h-3 gl-rounded-full gl-transition-all gl-duration-slow"
                    :style="`width: ${(count / busiestLabel) * 100}%`"
                  ></div>
                </div>
                <span
                  class="gl-text-base gl-leading-20 gl-font-semibold gl-text-default gl-flex gl-items-center gl-tabular-nums"
                >
                  <CountUp :end-val="count" :duration="2" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <CapabilityNotice v-if="epicsUnavailable" capability="epics" class="gl-flex-1 gl-min-h-0 gl-mt-6" />
    <div v-else class="gl-flex-1 gl-min-h-0 gl-mt-6">
      <div class="gl-flex gl-flex-col gl-gap-5">
        <h3 class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-uppercase gl-tracking-wide">
          {{ selectedItemType === 'issues' ? 'Issues' : 'Epics' }} by
          {{ selectedItemType === 'issues' ? 'Project' : 'Group' }}
        </h3>
      </div>
      <div
        class="gl-overflow-y-auto gl-border-1 gl-border-default gl-rounded-lg gl-mt-3"
        :class="{
          'gl-max-h-20': !isItemOpen,
          'gl-max-h-80': isItemOpen,
        }"
      >
        <div
          v-for="[path, grouped] in groupedItems"
          :key="path"
          class="gl-border-b-1 gl-border-default last:gl-border-b-0"
        >
          <details class="group [&_summary::-webkit-details-marker]:gl-hidden" @toggle="handleItemToggle">
            <summary
              class="gl-flex gl-items-center gl-justify-between gl-p-4 gl-bg-subtle gl-cursor-pointer hover:bg-(--gl-action-neutral-background-color-hover) gl-transition-colors"
            >
              <div class="gl-flex gl-items-center gl-min-w-0">
                <span class="gl-font-semibold gl-text-strong gl-truncate">{{ path }}</span>
                <span class="gl-ml-3 gl-text-base gl-leading-20 gl-text-subtle gl-flex-shrink-0">
                  ({{ grouped.length }})
                </span>
              </div>
              <svg
                aria-hidden="true"
                class="gl-w-5 gl-h-5 gl-transition-transform group-open:gl-rotate-180 gl-text-subtle gl-flex-shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
              </svg>
            </summary>
            <div class="gl-p-4 gl-space-y-4 gl-bg-default">
              <div
                v-for="item in grouped"
                :key="item.id"
                class="gl-p-5 gl-bg-subtle gl-rounded-lg gl-border-1 gl-border-default hover:gl-border-strong hover:gl-shadow-md gl-transition-all gl-duration-medium"
              >
                <div class="gl-flex gl-items-start gl-justify-between">
                  <div class="gl-flex-1 gl-min-w-0">
                    <a
                      :href="item.webUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="gl-text-link gl-font-semibold gl-transition-colors"
                    >
                      {{ item.title }}
                    </a>
                    <div class="gl-mt-3 gl-flex gl-flex-wrap gl-gap-3">
                      <span
                        class="gl-px-3 gl-py-2 gl-text-sm gl-leading-16 gl-font-semibold gl-rounded-full"
                        :class="{
                          'gl-bg-status-success gl-text-status-success': item.state === 'opened',
                          'gl-bg-status-danger gl-text-status-danger': item.state === 'closed',
                          'gl-bg-status-brand gl-text-status-brand': item.state === 'merged',
                        }"
                      >
                        {{ item.state }}
                      </span>
                      <span
                        v-if="isIssue(item) && item.weight"
                        class="gl-px-3 gl-py-2 gl-text-sm gl-leading-16 gl-font-semibold gl-bg-status-brand gl-text-status-brand gl-rounded-full"
                      >
                        Weight: {{ item.weight }}
                      </span>
                      <span
                        v-if="isIssue(item) && item.hasBlockingIssues"
                        class="gl-px-3 gl-py-2 gl-text-sm gl-leading-16 gl-font-semibold gl-bg-status-danger gl-text-status-danger gl-rounded-full"
                      >
                        Blocking
                      </span>
                      <span
                        v-for="label in (item.labels || []).slice(0, 3)"
                        :key="label"
                        class="gl-px-3 gl-py-2 gl-text-sm gl-leading-16 gl-bg-strong gl-text-subtle gl-rounded-full"
                      >
                        {{ label }}
                      </span>
                    </div>
                    <div class="gl-mt-3 gl-text-base gl-leading-20 gl-text-subtle gl-flex gl-items-center gl-gap-4">
                      <span class="gl-flex gl-items-center gl-gap-2">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          class="gl-h-5 gl-w-5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <title>Comments</title>
                          <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z"
                          />
                        </svg>
                        {{ item.commentCount }}
                      </span>
                      <span class="gl-text-subtle">|</span>
                      <span>{{ new Date(item.createdAt).toLocaleDateString() }}</span>
                      <template v-if="isIssue(item)">
                        <span class="gl-text-subtle">|</span>
                        <a
                          :href="`${props.instanceUrl}/${item.authorUsername}`"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="gl-text-link gl-transition-colors"
                        >
                          @{{ item.authorUsername }}
                        </a>
                      </template>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </details>
        </div>

        <div v-if="privateSummary.count > 0" class="gl-border-b-1 gl-border-default last:gl-border-b-0">
          <div class="gl-flex gl-items-center gl-justify-between gl-p-4 gl-bg-subtle">
            <div class="gl-flex gl-items-center gl-min-w-0">
              <span class="gl-font-semibold gl-text-strong gl-truncate">
                {{ selectedItemType === 'issues' ? 'Private projects' : 'Private groups' }}
              </span>
              <span class="gl-ml-3 gl-text-base gl-leading-20 gl-text-subtle gl-flex-shrink-0">
                ({{ privateSummary.count }})
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.gl-card {
  animation: fadeIn 0.3s ease-out;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.stat-card {
  transition: all 0.2s ease;
}

.stat-card:hover {
  transform: translateY(-2px);
}
</style>
