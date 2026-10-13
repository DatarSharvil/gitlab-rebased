<script setup lang="ts">
import { computed, ref } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import type { Epic, Issue, MergeRequest } from '~/shared/networkGraphSchema';
import { useDarkMode } from '../components/composables/useDarkMode';
import { type FilterState, getFilteredData } from './filterUtils';
import GitLabNetworkGraph from './GitLabNetworkGraph.vue';
import GitLabNetworkGraphLegend from './GitLabNetworkGraphLegend.vue';
import * as Graph from './graph';
import ImpactTitle from './ImpactTitle.vue';
import TopLevelFilters from './TopLevelFilters.vue';
import { useOpenOnWide } from './useOpenOnWide';

interface Props {
  epics: Epic[];
  issues: Issue[];
  mergeRequests: MergeRequest[];
  gitlabYear: string;
  capabilities: RunCapabilities;
}

const props = defineProps<Props>();

const isDark = useDarkMode();
const isFiltersVisible = useOpenOnWide();

const selectedMrTypes = ref<string[]>(['Authored']);
const showUserCreatedEpics = ref(false);
const showUserCreatedIssues = ref(false);
const selectedEpics = ref<string[]>([]);
const selectedIssues = ref<string[]>([]);
const selectedMrs = ref<string[]>([]);
const selectedProjects = ref<string[]>([]);

const initialGraphData = computed(() =>
  Graph.computeGraphData({
    epics: props.epics,
    issues: props.issues,
    mergeRequests: props.mergeRequests,
  }),
);

let hash = `${isDark.value ? 'dark' : 'light'}-${crypto.randomUUID()}`;

const computedGraphData = computed(() => {
  hash = crypto.randomUUID();
  // eslint-disable-next-line vue/no-side-effects-in-computed-properties -- rewriting this needs the graph exercised by hand
  layoutState.value = 'laying-out';

  const filteredData = getFilteredData(props.epics, props.issues, props.mergeRequests, initialGraphData.value, {
    selectedMrTypes: selectedMrTypes.value,
    showUserCreatedEpics: showUserCreatedEpics.value,
    showUserCreatedIssues: showUserCreatedIssues.value,
    selectedEpics: selectedEpics.value,
    selectedIssues: selectedIssues.value,
    selectedMrs: selectedMrs.value,
    selectedProjects: selectedProjects.value,
  });

  return Graph.computeGraphData(filteredData);
});

const layoutState = ref<'laying-out' | 'shown' | 'failed'>('laying-out');

const handleFilterUpdate = (filters: FilterState) => {
  selectedMrTypes.value = filters.selectedMrTypes;
  showUserCreatedEpics.value = filters.showUserCreatedEpics;
  showUserCreatedIssues.value = filters.showUserCreatedIssues;
  selectedEpics.value = filters.selectedEpics;
  selectedIssues.value = filters.selectedIssues;
  selectedMrs.value = filters.selectedMrs;
  selectedProjects.value = filters.selectedProjects;
};
</script>

<template>
  <div class="gl-h-screen gl-w-screen">
    <ImpactTitle :year="props.gitlabYear" :capabilities="props.capabilities" />
    <GitLabNetworkGraph
      :key="hash"
      :computed-graph-data="computedGraphData"
      :is-dark="isDark"
      @graph-ready="layoutState = 'shown'"
      @layout-failed="layoutState = 'failed'"
    />
    <GitLabNetworkGraphLegend
      :selected-mr-types="selectedMrTypes"
      :show-user-created-epics="showUserCreatedEpics"
      :show-user-created-issues="showUserCreatedIssues"
      :capabilities="props.capabilities"
    />
    <div
      v-if="layoutState !== 'shown'"
      class="gl-absolute gl-inset-0 gl-bg-overlap gl-z-4 gl-flex gl-items-center gl-justify-center"
    >
      <div role="status" class="gl-flex gl-flex-col gl-items-center gl-gap-5">
        <template v-if="layoutState === 'laying-out'">
          <div
            class="gl-animate-spin gl-rounded-full gl-h-9 gl-w-9 gl-border-4 border-(--gl-spinner-segment-color-default) gl-border-t-transparent"
          ></div>
          <div class="gl-text-default">Laying out the graph…</div>
        </template>
        <div v-else class="gl-text-default">The graph could not be laid out. Reload to try again.</div>
      </div>
    </div>

    <button
      type="button"
      class="gl-fixed gl-top-11 gl-left-5 gl-z-4 gl-bg-default gl-rounded-lg gl-shadow-lg gl-inline-flex gl-items-center gl-justify-center gl-h-7 gl-w-7 hover:bg-(--gl-action-neutral-background-color-hover) focus-visible:gl-focus gl-transition-all gl-duration-medium"
      :class="{ 'gl-rotate-180': isFiltersVisible }"
      @click="isFiltersVisible = !isFiltersVisible"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        class="gl-h-5 gl-w-5 gl-text-subtle gl-transition-transform gl-duration-medium"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <title>Filters</title>
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"
        />
      </svg>
    </button>

    <Transition
      enter-active-class="gl-transition-all gl-duration-[300ms] gl-ease"
      leave-active-class="gl-transition-all gl-duration-[300ms] gl-ease"
      enter-from-class="-gl-translate-x-full gl-opacity-0"
      leave-to-class="-gl-translate-x-full gl-opacity-0"
    >
      <div
        v-show="isFiltersVisible"
        class="gl-fixed gl-top-[6.5rem] gl-left-5 gl-z-4 gl-bg-default gl-rounded-xl gl-shadow-lg gl-border-1 gl-border-default gl-p-5 gl-w-[calc(100vw-2rem)] sm:gl-w-48 gl-max-h-[calc(100vh-9rem)] gl-overflow-y-auto"
      >
        <TopLevelFilters
          :epics="props.epics"
          :issues="props.issues"
          :merge-requests="props.mergeRequests"
          :computed-graph-data="computedGraphData"
          :capabilities="props.capabilities"
          @update:filters="handleFilterUpdate"
        />
      </div>
    </Transition>
  </div>
</template>
