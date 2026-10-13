<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Multiselect from 'vue-multiselect';
import type { RunCapabilities } from '~/shared/capabilities';
import type { Epic, Issue, MergeRequest } from '~/shared/networkGraphSchema';
import '../styles/multiselect.css';
import { type FilterState, getFilteredData } from './filterUtils';
import * as Graph from './graph';
import SpecificFilters from './SpecificFilters.vue';

interface Props {
  epics: Epic[];
  capabilities: RunCapabilities;
  issues: Issue[];
  mergeRequests: MergeRequest[];
  computedGraphData: Graph.GraphData;
}

const props = defineProps<Props>();
const emit = defineEmits(['update:filters']);

const NODE_COUNT_LIMIT = 2500;

const selectedMrTypes = ref<string[]>(['Authored']);
const showUserCreatedEpics = ref(false);
const showUserCreatedIssues = ref(false);
const selectedEpics = ref<string[]>([]);
const selectedIssues = ref<string[]>([]);
const selectedMrs = ref<string[]>([]);
const selectedProjects = ref<string[]>([]);

const showNodeCountWarning = ref(false);

const pendingChanges = ref<FilterState | null>(null);

const validateFilters = (changes: FilterState) => {
  const filteredData = getFilteredData(
    props.epics,
    props.issues,
    props.mergeRequests,
    props.computedGraphData,
    changes,
  );

  const tempGraphData = Graph.computeGraphData(filteredData);

  if (Object.keys(tempGraphData.nodes).length > NODE_COUNT_LIMIT) {
    showNodeCountWarning.value = true;
    pendingChanges.value = changes;
    return false;
  }
  return true;
};

const updateFilters = (changes: FilterState) => {
  if (validateFilters(changes)) {
    emit('update:filters', changes);
  }
};

const handleSpecificFiltersUpdate = (specificFilters: {
  selectedEpics: string[];
  selectedIssues: string[];
  selectedMrs: string[];
  selectedProjects: string[];
}) => {
  selectedEpics.value = specificFilters.selectedEpics;
  selectedIssues.value = specificFilters.selectedIssues;
  selectedMrs.value = specificFilters.selectedMrs;
  selectedProjects.value = specificFilters.selectedProjects;
};

watch(
  [
    selectedMrTypes,
    showUserCreatedEpics,
    showUserCreatedIssues,
    selectedEpics,
    selectedIssues,
    selectedMrs,
    selectedProjects,
  ],
  () => {
    const changes = {
      selectedMrTypes: selectedMrTypes.value,
      showUserCreatedEpics: showUserCreatedEpics.value,
      showUserCreatedIssues: showUserCreatedIssues.value,
      selectedEpics: selectedEpics.value,
      selectedIssues: selectedIssues.value,
      selectedMrs: selectedMrs.value,
      selectedProjects: selectedProjects.value,
    };
    updateFilters(changes);
  },
  { immediate: true },
);

const mrTypes = computed(() => {
  const types = new Set<string>();
  for (const mr of props.mergeRequests) {
    for (const type of mr.mrType) {
      types.add(type);
    }
  }
  return Array.from(types);
});

const confirmLargeNodeCount = () => {
  showNodeCountWarning.value = false;
  if (pendingChanges.value) {
    emit('update:filters', pendingChanges.value);
    pendingChanges.value = null;
  }
};

const cancelLargeNodeCount = () => {
  showNodeCountWarning.value = false;
  pendingChanges.value = null;

  selectedMrTypes.value = ['Authored', 'Assigned', 'Reviewed'];
  showUserCreatedEpics.value = false;
  showUserCreatedIssues.value = false;
  selectedEpics.value = [];
  selectedIssues.value = [];
  selectedMrs.value = [];
};
</script>

<template>
  <div class="gl-space-y-5">
    <div class="gl-border-b-1 gl-border-default gl-pb-5 gl-text-sm gl-leading-16">
      <ul class="gl-mt-2 gl-text-base gl-leading-20 gl-text-subtle gl-space-y-2">
        <li class="gl-flex gl-items-center">
          <span class="gl-mr-3">•</span>
          Zoom in to see titles
        </li>
        <li class="gl-flex gl-items-center">
          <span class="gl-mr-3">•</span>
          Double click to see details
        </li>
        <li class="gl-flex gl-items-center">
          <span class="gl-mr-3">•</span>
          Triple click to select all nodes and drag them
        </li>
      </ul>
    </div>

    <div>
      <h3 class="gl-heading-4 gl-mb-0">Content Filters</h3>
      <span class="gl-flex gl-items-center gl-text-base gl-leading-20 gl-text-subtle">
        Filter the graph based on your content and interactions!
      </span>
    </div>

    <div>
      <label for="mr-type-filter" class="gl-block gl-text-base gl-leading-20 gl-font-semibold gl-text-default gl-mb-3">
        MRs you've worked on
      </label>
      <Multiselect
        id="mr-type-filter"
        v-model="selectedMrTypes"
        :options="mrTypes"
        :multiple="true"
        :close-on-select="false"
        placeholder="Select MR types"
      />
    </div>

    <div v-if="capabilities.epics" class="gl-flex gl-items-center">
      <div class="gl-relative gl-flex gl-items-center">
        <input
          :id="'epic-filter'"
          v-model="showUserCreatedEpics"
          type="checkbox"
          class="peer gl-h-5 gl-w-5 gl-cursor-pointer gl-appearance-none gl-rounded-base gl-border-1 gl-border-control-default checked:border-(--gl-control-border-color-selected-default) checked:bg-(--gl-control-background-color-selected-default) focus-visible:gl-focus gl-transition-all gl-duration-medium"
        />
        <svg
          aria-hidden="true"
          class="gl-pointer-events-none gl-absolute gl-h-5 gl-w-5 text-(--gl-control-indicator-color-selected) gl-opacity-0 peer-checked:gl-opacity-10"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          stroke-width="3"
        >
          <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      </div>
      <label
        :for="'epic-filter'"
        class="gl-ml-3 gl-block gl-text-lg gl-leading-24 gl-font-semibold gl-text-default gl-cursor-pointer"
      >
        Epics you've created
      </label>
    </div>

    <div class="gl-flex gl-items-center">
      <div class="gl-relative gl-flex gl-items-center">
        <input
          :id="'issue-filter'"
          v-model="showUserCreatedIssues"
          type="checkbox"
          class="peer gl-h-5 gl-w-5 gl-cursor-pointer gl-appearance-none gl-rounded-base gl-border-1 gl-border-control-default checked:border-(--gl-control-border-color-selected-default) checked:bg-(--gl-control-background-color-selected-default) focus-visible:gl-focus gl-transition-all gl-duration-medium"
        />
        <svg
          aria-hidden="true"
          class="gl-pointer-events-none gl-absolute gl-h-5 gl-w-5 text-(--gl-control-indicator-color-selected) gl-opacity-0 peer-checked:gl-opacity-10"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          stroke-width="3"
        >
          <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      </div>
      <label
        :for="'issue-filter'"
        class="gl-ml-3 gl-block gl-text-lg gl-leading-24 gl-font-semibold gl-text-default gl-cursor-pointer"
      >
        Issues you've created
      </label>
    </div>

    <div class="gl-border-t-1 gl-border-default gl-pt-6">
      <SpecificFilters
        :epics="epics"
        :issues="issues"
        :merge-requests="mergeRequests"
        :capabilities="capabilities"
        @update:filters="handleSpecificFiltersUpdate"
      />
    </div>

    <Teleport v-if="showNodeCountWarning" to="body">
      <div class="gl-fixed gl-inset-0 gl-z-4 gl-flex gl-items-center gl-justify-center">
        <button
          type="button"
          class="gl-absolute gl-inset-0 gl-bg-overlay"
          aria-label="Cancel"
          @click="cancelLargeNodeCount"
        ></button>

        <div class="gl-relative gl-bg-default gl-rounded-lg gl-shadow-lg gl-max-w-62 gl-w-full gl-mx-5 gl-p-5">
          <h3 class="gl-heading-4 gl-mb-3">Large Graph Warning</h3>
          <p class="gl-text-subtle gl-mb-6">
            The selected filters will result in more than 2,500 nodes. Rendering may take a while. Do you want to
            proceed?
          </p>
          <div class="gl-flex gl-justify-end gl-gap-4">
            <button
              type="button"
              class="gl-inline-flex gl-items-center gl-justify-center gl-h-7 gl-px-4 gl-text-base gl-leading-20 gl-font-semibold gl-text-default hover:bg-(--gl-action-neutral-background-color-hover) gl-rounded-lg gl-transition-colors"
              @click="cancelLargeNodeCount"
            >
              Cancel
            </button>
            <button
              type="button"
              class="gl-inline-flex gl-items-center gl-justify-center gl-h-7 gl-px-4 gl-text-base gl-leading-20 gl-font-semibold text-(--gl-button-confirm-primary-foreground-color-default) bg-(--gl-button-confirm-primary-background-color-default) hover:bg-(--gl-button-confirm-primary-background-color-hover) gl-rounded-lg gl-transition-colors"
              @click="confirmLargeNodeCount"
            >
              Confirm
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
