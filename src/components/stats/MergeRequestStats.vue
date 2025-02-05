<script setup lang="ts">
import { computed, onMounted, ref, onUnmounted } from "vue";
import MergeRequestList from "../MergeRequestList.vue";
import { calculateReviewTimeStats } from "../../utils/reviewTimeStats";
import type { z } from "zod";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import CountUp from "../countup/countup.vue";
import { useDarkModeStore } from "../stores/darkMode";
import { createPinia } from "pinia";
import UserTitle from "../UserTitle.vue";

const props = defineProps<{
  instanceUrl: string;
  currentUser: string;
  assignedMergeRequests: z.infer<typeof mergeRequestsSchema>;
  authoredMergeRequests: z.infer<typeof mergeRequestsSchema>;
  reviewedMergeRequests: z.infer<typeof mergeRequestsSchema>;
}>();

type MRType = "assigned" | "reviewed" | "authored";
type MergeRequest = z.infer<
  typeof mergeRequestsSchema
>["publicMergeRequests"][number];
type PrivateMergeRequest = z.infer<
  typeof mergeRequestsSchema
>["privateMergeRequests"][number];

const selectedType = ref<MRType>("authored");
const includePrivate = ref(false);
const timeMetric = ref<"median" | "average">("median");
const filterType = ref<"month" | "milestone">("month");
const selectedFilter = ref<string>("");
const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
const isMRItemOpen = ref<boolean>(false);
const isMobile = ref(window.innerWidth < 640);

const handleMRItemOpen = (open: boolean) => {
  isMRItemOpen.value = open;
};

onMounted(() => {
  darkModeStore.init();
  
  const handleResize = () => {
    isMobile.value = window.innerWidth < 640;
  };

  window.addEventListener('resize', handleResize);
  handleResize(); 

  
  onUnmounted(() => {
    window.removeEventListener('resize', handleResize);
  });
});


const hasPrivateMRs = computed(() => {
  return (
    props.assignedMergeRequests.privateMergeRequests.length > 0 ||
    props.reviewedMergeRequests.privateMergeRequests.length > 0 ||
    props.authoredMergeRequests.privateMergeRequests.length > 0
  );
});

const currentStats = computed(() => {
  const statsMap = {
    assigned: props.assignedMergeRequests as unknown as {
      publicMergeRequests: MergeRequest[];
      privateMergeRequests: PrivateMergeRequest[];
    },
    reviewed: props.reviewedMergeRequests as unknown as {
      publicMergeRequests: MergeRequest[];
      privateMergeRequests: PrivateMergeRequest[];
    },
    authored: props.authoredMergeRequests as unknown as {
      publicMergeRequests: MergeRequest[];
      privateMergeRequests: PrivateMergeRequest[];
    },
  };
  return statsMap[selectedType.value];
});

const mergeRequests = computed(() => {
  const stats = currentStats.value;
  const mrs = includePrivate.value
    ? [...stats.publicMergeRequests, ...stats.privateMergeRequests]
    : stats.publicMergeRequests;

  if (!selectedFilter.value) return mrs;

  return mrs.filter((mr) => {
    if (filterType.value === "milestone") {
      return mr.milestone === selectedFilter.value;
    }
    if (!mr.mergedAt) return false;
    const month = new Date(mr.mergedAt).toLocaleString("default", {
      month: "long",
    });
    return month === selectedFilter.value;
  });
});

const filterOptions = computed(() => {
  const stats = currentStats.value;
  const mrs = [...stats.publicMergeRequests, ...stats.privateMergeRequests];

  if (filterType.value === "milestone") {
    return Array.from(
      new Set(
        mrs.map((mr) => mr.milestone).filter((m): m is string => Boolean(m))
      )
    );
  }

  return Array.from(
    new Set(
      mrs
        .filter((mr) => mr.mergedAt)
        .map((mr) =>
          new Date(mr.mergedAt as string).toLocaleString("default", {
            month: "long",
          })
        )
    )
  ).sort((a, b) => {
    const months = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];
    return months.indexOf(a) - months.indexOf(b);
  });
});

const reviewTimeStats = computed(() => {
  return calculateReviewTimeStats(
    mergeRequests.value as MergeRequest[],
    timeMetric.value
  );
});

const stats = computed(() => ({
  totalReviews: mergeRequests.value.length,
  reviewTime: reviewTimeStats.value,
  totalAdditions: mergeRequests.value.reduce(
    (acc, mr) => acc + mr.totalLinesAdded,
    0
  ),
  totalDeletions: mergeRequests.value.reduce(
    (acc, mr) => acc + mr.totalLinesDeleted,
    0
  ),
  totalCommits: mergeRequests.value.reduce(
    (acc, mr) =>
      acc +
      mr.commitCounts.reduce((sum, count) => sum + count.numberOfCommits, 0),
    0
  ),
}));

const projectMergeRequests = computed(() => {
  const projectMap = new Map<string, (MergeRequest | PrivateMergeRequest)[]>();

  for (const mr of mergeRequests.value) {
    if (!projectMap.has(mr.projectId)) {
      projectMap.set(mr.projectId, []);
    }
    const project = projectMap.get(mr.projectId);
    if (project) {
      project.push(mr);
    }
  }

  return new Map(
    [...projectMap.entries()].sort(([, a], [, b]) => b.length - a.length)
  );
});
</script>

<template>
  <div
    class="p-6 bg-white dark:bg-gray-800 rounded-2xl shadow-xl flex flex-col"
  >
    <div class="flex flex-col gap-4">
      <UserTitle
        title="Merge Requests"
        :instanceUrl="props.instanceUrl"
        :currentUser="props.currentUser"
      />
      <div class="flex flex-col sm:flex-row flex-wrap gap-4 items-start sm:items-center">
        <!-- MR Type Tabs -->
        <div class="flex rounded-lg bg-gray-100 dark:bg-gray-700 p-1 w-full sm:w-auto overflow-x-auto">
          <button
            v-for="type in ['authored', 'assigned', 'reviewed']"
            :key="type"
            @click="selectedType = type as MRType"
            :class="[
              'px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap flex-1 sm:flex-auto',
              selectedType === type
                ? 'bg-blue-500 text-white'
                : 'text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600',
            ]"
          >
            {{ type.charAt(0).toUpperCase() + type.slice(1) }}
          </button>
        </div>

        <!-- Filter Controls -->
        <div class="flex flex-wrap gap-2 w-full sm:w-auto">
          <select
            v-model="filterType"
            class="bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-md px-3 py-2 text-sm flex-1 sm:flex-none min-w-[100px]"
          >
            <option value="month">Month</option>
            <option value="milestone">Milestone</option>
          </select>
          <select
            v-model="selectedFilter"
            class="bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-md px-3 py-2 text-sm flex-1 sm:flex-none min-w-[120px]"
          >
            <option value="">All</option>
            <option
              v-for="option in filterOptions"
              :key="option"
              :value="option"
            >
              {{ option }}
            </option>
          </select>
        </div>

        <!-- Privacy Toggle -->
        <div v-if="hasPrivateMRs" class="flex items-center w-full sm:w-auto">
          <label class="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              v-model="includePrivate"
              class="sr-only peer"
            />
            <div
              class="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 dark:peer-focus:ring-blue-800 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-blue-600"
            ></div>
            <span
              class="ms-3 text-sm font-medium text-gray-900 dark:text-gray-300 whitespace-nowrap"
              >Include Private</span
            >
          </label>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 my-8">
      <div
        class="p-4 bg-gray-100/80 dark:bg-gray-700/50 rounded-lg text-center hover:bg-gray-200/80 dark:hover:bg-gray-600 transition-colors"
      >
        <h3 class="text-sm text-gray-600 dark:text-gray-400">
          Total {{ selectedType.charAt(0).toUpperCase() + selectedType.slice(1) }}
        </h3>
        <p
          class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center"
        >
          <CountUp :end-val="stats.totalReviews" :duration="1" />
        </p>
      </div>
      <div
        class="p-4 bg-gray-100/80 dark:bg-gray-700/50 rounded-lg hover:bg-gray-200/80 dark:hover:bg-gray-600 transition-colors"
      >
        <div class="flex justify-center items-center mb-2">
          <h3 class="text-sm text-gray-600 dark:text-gray-400">Review Time</h3>
        </div>
        <p
          class="text-2xl font-bold dark:text-white text-center flex justify-center items-center"
        >
          <CountUp
            :end-val="stats.reviewTime"
            :duration="1"
            :decimal-places="1"
          />
          <span class="ml-1">hours</span>
        </p>
        <div class="flex justify-center mt-2 gap-1">
          <button
            v-for="metric in ['median', 'average']"
            :key="metric"
            @click="timeMetric = metric as 'median' | 'average'"
            :class="[
              'px-2 py-1 text-xs font-medium rounded-lg transition-colors',
              timeMetric === metric
                ? 'bg-green-500 text-white'
                : 'bg-gray-100 dark:bg-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-500',
            ]"
          >
            {{ metric.charAt(0).toUpperCase() + metric.slice(1) }}
          </button>
        </div>
      </div>
      <div
        class="p-4 bg-gray-100/80 dark:bg-gray-700/50 rounded-lg text-center hover:bg-gray-200/80 dark:hover:bg-gray-600 transition-colors"
      >
        <h3 class="text-sm text-gray-600 dark:text-gray-400">Total Commits</h3>
        <p
          class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center"
        >
          <CountUp :end-val="stats.totalCommits" :duration="1" />
        </p>
      </div>
      <div
        class="p-4 bg-gray-100/80 dark:bg-gray-700/50 rounded-lg text-center hover:bg-gray-200/80 dark:hover:bg-gray-600 transition-colors"
      >
        <h3 class="text-sm text-gray-600 dark:text-gray-400">Projects</h3>
        <p
          class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center"
        >
          <CountUp :end-val="projectMergeRequests.size" :duration="1" />
        </p>
      </div>
    </div>

    <div
      class="p-4 bg-gray-100/80 dark:bg-gray-700/50 rounded-lg mb-8 hover:bg-gray-200/80 dark:hover:bg-gray-600 transition-colors"
    >
      <h3 class="text-sm text-gray-600 dark:text-gray-400 mb-4">
        Code Changes
      </h3>
      <div class="flex items-center gap-4">
        <div class="flex-1">
          <div class="flex justify-between text-sm mb-1">
            <span class="text-green-600 dark:text-green-400">Added</span>
            <span class="text-green-600 dark:text-green-400 flex items-center">
              <CountUp :end-val="stats.totalAdditions" :duration="2" />
              <span class="ml-1">lines</span>
            </span>
          </div>
          <div class="w-full bg-gray-200 dark:bg-gray-600 rounded-full h-2.5">
            <div
              class="bg-green-500 h-2.5 rounded-full"
              :style="`width: ${
                (stats.totalAdditions /
                  (stats.totalAdditions + stats.totalDeletions)) *
                100
              }%`"
            ></div>
          </div>
        </div>
        <div class="flex-1">
          <div class="flex justify-between text-sm mb-1">
            <span class="text-red-600 dark:text-red-400">Deleted</span>
            <span class="text-red-600 dark:text-red-400 flex items-center">
              <CountUp :end-val="stats.totalDeletions" :duration="2" />
              <span class="ml-1">lines</span>
            </span>
          </div>
          <div class="w-full bg-gray-200 dark:bg-gray-600 rounded-full h-2.5">
            <div
              class="bg-red-500 h-2.5 rounded-full"
              :style="`width: ${
                (stats.totalDeletions /
                  (stats.totalAdditions + stats.totalDeletions)) *
                100
              }%`"
            ></div>
          </div>
        </div>
      </div>
    </div>

    <div class="flex-1 overflow-hidden">
      <div class="flex flex-col gap-4">
        <h3 class="text-sm text-gray-600 dark:text-gray-400 mb-2">Projects</h3>
      </div>
      <div
        :class="{
          'overflow-y-auto': true,
          'rounded-lg': true,
          'max-h-[15rem]': !isMRItemOpen,
          'max-h-[25rem]': isMRItemOpen && !isMobile,
          'max-h-[40rem]': isMRItemOpen && isMobile,
        }"
      >
        <div v-for="[projectId, mrs] in projectMergeRequests" :key="projectId">
          <MergeRequestList
            :title="
              'projectName' in mrs[0] ? mrs[0].projectName : 'Unknown Project'
            "
            :mergeRequests="mrs.filter((mr): mr is MergeRequest => !mr.private && 'projectName' in mr)"
            :privateMergeRequests="
              mrs.filter((mr) => mr.private || !('projectName' in mr))
            "
            @toggle="handleMRItemOpen"
          />
        </div>
      </div>
    </div>
  </div>
</template>
