<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import VAC from "vue3-apexcharts";
import type {
  mergeRequestsSchema,
  publicMergeRequestSchema,
} from "../../node/merge_request/merge_request_etl";
import type { z } from "zod";
import { useDarkModeStore } from "../stores/darkMode";
import { createPinia } from "pinia";
import MergeRequestList from "../MergeRequestList.vue";

const VueApexCharts = VAC as typeof VAC;
const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
  darkModeStore.init();
});

type MergeRequests = z.infer<typeof mergeRequestsSchema>;
type PublicMergeRequest = z.infer<typeof publicMergeRequestSchema>;

const props = defineProps<{
  assignedMRs: MergeRequests;
  authoredMRs: MergeRequests;
  reviewedMRs: MergeRequests;
}>();

const viewMode = ref<"monthly" | "milestone">("monthly");
const metricMode = ref<"count" | "lines">("count");
const includePrivate = ref(false);
const showDataLabels = ref(false);
const showMRsWithoutMilestone = ref(false);
const sortMode = ref<"merged" | "created">("merged");
const showOpenMRs = ref(false);

const hasPrivateMRs = computed(
  () =>
    props.assignedMRs.privateMergeRequests.length > 0 ||
    props.authoredMRs.privateMergeRequests.length > 0 ||
    props.reviewedMRs.privateMergeRequests.length > 0
);
const processMonthlyData = (
  mrs: z.infer<typeof mergeRequestsSchema>,
  mode: "count" | "lines",
  includePrivate: boolean
) => {
  const monthlyData = new Array(12).fill(0);
  const mrsToProcess = includePrivate
    ? [...mrs.publicMergeRequests, ...mrs.privateMergeRequests]
    : mrs.publicMergeRequests;

  for (const mr of mrsToProcess) {
    const date = sortMode.value === "merged" ? mr.mergedAt : mr.createdAt;
    if (!date) continue;
    const month = new Date(date).getMonth();
    if (mode === "count") {
      monthlyData[month]++;
    } else {
      monthlyData[month] += mr.totalLinesAdded + mr.totalLinesDeleted;
    }
  }
  return monthlyData;
};

const processMilestoneData = (
  mrs: z.infer<typeof mergeRequestsSchema>,
  mode: "count" | "lines",
  includePrivate: boolean
) => {
  const milestoneMap = new Map<string, number>();
  const mrsToProcess = includePrivate
    ? [...mrs.publicMergeRequests, ...mrs.privateMergeRequests]
    : mrs.publicMergeRequests;

  for (const mr of mrsToProcess) {
    
    if (sortMode.value === "merged" && !mr.mergedAt) continue;

    
    if ("milestone" in mr && typeof mr.milestone === "string" && mr.milestone) {
      const currentValue = milestoneMap.get(mr.milestone) || 0;
      milestoneMap.set(
        mr.milestone,
        currentValue +
          (mode === "count" ? 1 : mr.totalLinesAdded + mr.totalLinesDeleted)
      );
    }
  }
  return Array.from(milestoneMap.entries()).sort((a, b) => {
    const numA = Number.parseInt(a[0]);
    const numB = Number.parseInt(b[0]);

    if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
      return numA - numB;
    }

    return a[0].localeCompare(b[0]);
  });
};

const monthlyData = computed(() => ({
  assigned: processMonthlyData(
    props.assignedMRs,
    metricMode.value,
    includePrivate.value
  ),
  authored: processMonthlyData(
    props.authoredMRs,
    metricMode.value,
    includePrivate.value
  ),
  reviewed: processMonthlyData(
    props.reviewedMRs,
    metricMode.value,
    includePrivate.value
  ),
}));

const milestoneData = computed(() => ({
  assigned: processMilestoneData(
    props.assignedMRs,
    metricMode.value,
    includePrivate.value
  ),
  authored: processMilestoneData(
    props.authoredMRs,
    metricMode.value,
    includePrivate.value
  ),
  reviewed: processMilestoneData(
    props.reviewedMRs,
    metricMode.value,
    includePrivate.value
  ),
}));

const mrsWithoutMilestone = computed(() => {
  const mrsWithoutMilestone = {
    publicAssigned: props.assignedMRs.publicMergeRequests.filter(
      (mr) => !mr.milestone
    ),
    privateAssigned: props.assignedMRs.privateMergeRequests.filter(
      (mr) => !mr.milestone
    ),

    publicAuthored: props.authoredMRs.publicMergeRequests.filter(
      (mr) => !mr.milestone
    ),
    privateAuthored: props.authoredMRs.privateMergeRequests.filter(
      (mr) => !mr.milestone
    ),

    publicReviewed: props.reviewedMRs.publicMergeRequests.filter(
      (mr) => !mr.milestone
    ),
    privateReviewed: props.reviewedMRs.privateMergeRequests.filter(
      (mr) => !mr.milestone
    ),
  };
  return {
    mrsWithoutMilestone,
    hasMRsWithoutMilestone: Object.values(mrsWithoutMilestone).some(
      (mr) => mr.length > 0
    ),
  };
});

const openMRs = computed(() => {
  const openMRsList = {
    publicAssigned: props.assignedMRs.publicMergeRequests.filter(
      (mr) => !mr.mergedAt
    ),
    privateAssigned: props.assignedMRs.privateMergeRequests.filter(
      (mr) => !mr.mergedAt
    ),
    publicAuthored: props.authoredMRs.publicMergeRequests.filter(
      (mr) => !mr.mergedAt
    ),
    privateAuthored: props.authoredMRs.privateMergeRequests.filter(
      (mr) => !mr.mergedAt
    ),
    publicReviewed: props.reviewedMRs.publicMergeRequests.filter(
      (mr) => !mr.mergedAt
    ),
    privateReviewed: props.reviewedMRs.privateMergeRequests.filter(
      (mr) => !mr.mergedAt
    ),
  };
  return {
    openMRsList,
    hasOpenMRs: Object.values(openMRsList).some((mr) => mr.length > 0),
  };
});

const monthlyChartOptions = computed(
  () =>
    ({
      chart: {
        type: "area",
        height: 350,
        toolbar: {
          show: true,
        },
        zoom: {
          enabled: true,
        },
        foreColor: darkModeStore.isDark ? "#e5e7eb" : "#1f2937",
      },
      dataLabels: {
        enabled: showDataLabels.value,
        style: {
          fontSize: "10px",
          fontWeight: "normal",
        },
      },
      stroke: {
        curve: "smooth",
        width: 2,
      },
      colors: ["#3B82F6", "#10B981", "#6366F1"],
      fill: {
        type: "gradient",
        gradient: {
          shadeIntensity: 1,
          opacityFrom: 0.7,
          opacityTo: 0.3,
          stops: [0, 90, 100],
        },
      },
      xaxis: {
        categories: [
          "Jan",
          "Feb",
          "Mar",
          "Apr",
          "May",
          "Jun",
          "Jul",
          "Aug",
          "Sep",
          "Oct",
          "Nov",
          "Dec",
        ],
        title: {
          text: "Month",
        },
      },
      yaxis: {
        title: {
          text:
            metricMode.value === "count" ? "Number of MRs" : "Lines Changed",
        },
      },
      tooltip: {
        theme: darkModeStore.isDark ? "dark" : "light",
        shared: true,
        intersect: false,
        y: {
          formatter: (value: number) => {
            if (metricMode.value === "count") {
              return value.toFixed(0);
            }
            return `${value.toLocaleString()} lines`;
          },
        },
      },
      legend: {
        position: "bottom",
        horizontalAlign: "center",
        offsetY: 8,
        itemMargin: {
          horizontal: 12,
        },
      },
    } satisfies ApexCharts.ApexOptions)
);


const milestoneChartOptions = computed(() => ({
  ...monthlyChartOptions.value,
  xaxis: {
    categories: Array.from(
      new Set([
        ...milestoneData.value.assigned.map(([m]) => m),
        ...milestoneData.value.authored.map(([m]) => m),
        ...milestoneData.value.reviewed.map(([m]) => m),
      ])
    ),
    title: {
      text: "Milestone",
    },
    labels: {
      rotate: -45,
      maxHeight: 100,
    },
  },
}));


const monthlySeriesData = computed(() => [
  {
    name: "Assigned",
    data: monthlyData.value.assigned,
  },
  {
    name: "Authored",
    data: monthlyData.value.authored,
  },
  {
    name: "Reviewed",
    data: monthlyData.value.reviewed,
  },
]);

const milestoneSeriesData = computed(() => {
  const allMilestones = Array.from(
    new Set([
      ...milestoneData.value.assigned.map(([m]) => m),
      ...milestoneData.value.authored.map(([m]) => m),
      ...milestoneData.value.reviewed.map(([m]) => m),
    ])
  );

  return [
    {
      name: "Assigned",
      data: allMilestones.map(
        (milestone) =>
          milestoneData.value.assigned.find(([m]) => m === milestone)?.[1] || 0
      ),
    },
    {
      name: "Authored",
      data: allMilestones.map(
        (milestone) =>
          milestoneData.value.authored.find(([m]) => m === milestone)?.[1] || 0
      ),
    },
    {
      name: "Reviewed",
      data: allMilestones.map(
        (milestone) =>
          milestoneData.value.reviewed.find(([m]) => m === milestone)?.[1] || 0
      ),
    },
  ];
});

const mrWithMostLinesChanged = computed(() => {
  const findMostLines = (mrs: PublicMergeRequest[]) =>
    mrs.reduce<PublicMergeRequest | null>((max, mr) => {
      const totalLines = mr.totalLinesAdded + mr.totalLinesDeleted;
      const maxLines = max ? max.totalLinesAdded + max.totalLinesDeleted : 0;
      return totalLines > maxLines ? mr : max;
    }, null);

  return {
    assigned: findMostLines(props.assignedMRs.publicMergeRequests),
    authored: findMostLines(props.authoredMRs.publicMergeRequests),
    reviewed: findMostLines(props.reviewedMRs.publicMergeRequests),
  };
});

const milestoneWithMostMRs = computed(() => {
  const milestoneWithMostMRs = milestoneData.value.authored.reduce<
    [string, number]
  >(
    (acc, curr) => {
      const [milestone, count] = curr;
      if (!acc.length || count > acc[1]) {
        return [milestone, count];
      }
      return acc;
    },
    ["", 0]
  );
  return milestoneWithMostMRs;
});
</script>

<template>
  <div class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-gl-card">
    <div class="flex flex-col gap-4 mb-6">
      <h2 class="text-2xl font-bold text-neutral-900 dark:text-white">
        Merge Request Trends
      </h2>
      <div class="flex flex-wrap gap-4">
        <!-- View Mode Toggle -->
        <div class="flex gap-2">
          <button
            @click="viewMode = 'monthly'"
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              viewMode === 'monthly'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
          >
            Monthly
          </button>
          <button
            @click="viewMode = 'milestone'"
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              viewMode === 'milestone'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
          >
            By Milestone
          </button>
        </div>

        <!-- Metric Mode Toggle -->
        <div class="flex gap-2">
          <button
            @click="metricMode = 'count'"
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              metricMode === 'count'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
          >
            MR Count
          </button>
          <button
            @click="metricMode = 'lines'"
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              metricMode === 'lines'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
          >
            Lines Changed
          </button>
        </div>

        <!-- Sort Mode Toggle -->
        <div class="flex gap-2">
          <button
            @click="sortMode = 'merged'"
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              sortMode === 'merged'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
          >
            Merged Date
          </button>
          <button
            @click="sortMode = 'created'"
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              sortMode === 'created'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
          >
            Created Date
          </button>
        </div>

        <!-- Data Labels Toggle -->
        <div class="flex items-center">
          <label class="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              v-model="showDataLabels"
              class="sr-only peer"
            />
            <div
              class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
            ></div>
            <span
              class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300 whitespace-nowrap"
              >Show Labels</span
            >
          </label>
        </div>

        <!-- Privacy Toggle -->
        <div v-if="hasPrivateMRs" class="flex items-center">
          <label class="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              v-model="includePrivate"
              class="sr-only peer"
            />
            <div
              class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
            ></div>
            <span
              class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300 whitespace-nowrap"
              >Include Private</span
            >
          </label>
        </div>
      </div>
    </div>

    <div class="h-[400px]">
      <VueApexCharts
        v-if="viewMode === 'monthly'"
        type="area"
        height="100%"
        :options="monthlyChartOptions"
        :series="monthlySeriesData"
      />
      <VueApexCharts
        v-else
        type="area"
        height="100%"
        :options="milestoneChartOptions"
        :series="milestoneSeriesData"
      />
    </div>
    <div
      class="mt-2 text-sm text-neutral-600 dark:text-neutral-400 flex flex-col gap-2"
    >
      <p>
        This chart shows the
        {{
          metricMode === "count"
            ? "number of merge requests"
            : "lines of code changed"
        }}
        over time (by {{ sortMode === "merged" ? "merge" : "creation" }} date),
        categorized by your role (assigned, authored, or reviewed).
      </p>
      <p class="mt-2" v-if="milestoneWithMostMRs[0]">
        You created the most merge requests in the
        <span class="font-bold">
          {{ milestoneWithMostMRs[0] }}
        </span>
        milestone with
        <span class="font-bold">
          {{ milestoneWithMostMRs[1] }}
        </span>
        MRs.
      </p>
      <p v-if="mrWithMostLinesChanged.authored">
        Your largest merge request was
        <span class="font-bold">
          <a
            :href="mrWithMostLinesChanged.authored.webUrl"
            target="_blank"
            class="text-blue-500 hover:text-blue-600"
            >{{ mrWithMostLinesChanged.authored.title }}</a
          >
        </span>
        with
        <span class="font-bold">
          {{
            mrWithMostLinesChanged.authored.totalLinesAdded +
            mrWithMostLinesChanged.authored.totalLinesDeleted
          }}
        </span>
        lines changed.
      </p>
      <p v-if="mrWithMostLinesChanged.reviewed">
        Your largest MR review was
        <span class="font-bold">
          <a
            :href="mrWithMostLinesChanged.reviewed.webUrl"
            target="_blank"
            class="text-blue-500 hover:text-blue-600"
            >{{ mrWithMostLinesChanged.reviewed.title }}</a
          >
        </span>
        with
        <span class="font-bold">
          {{
            mrWithMostLinesChanged.reviewed.totalLinesAdded +
            mrWithMostLinesChanged.reviewed.totalLinesDeleted
          }}
        </span>
        lines changed.
      </p>
    </div>

    <div v-if="viewMode === 'milestone'" class="mt-8 space-y-4">
      <button
        v-if="mrsWithoutMilestone.hasMRsWithoutMilestone"
        @click="showMRsWithoutMilestone = !showMRsWithoutMilestone"
        class="flex items-center justify-between w-full text-lg font-semibold text-neutral-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400"
      >
        <div class="flex flex-row">
          <span>Merge Requests Without Milestones</span
          ><span class="text-neutral-500 dark:text-neutral-400 ml-2">
            ({{
              mrsWithoutMilestone.mrsWithoutMilestone.publicAssigned.length +
              mrsWithoutMilestone.mrsWithoutMilestone.privateAssigned.length +
              mrsWithoutMilestone.mrsWithoutMilestone.publicAuthored.length +
              mrsWithoutMilestone.mrsWithoutMilestone.privateAuthored.length +
              mrsWithoutMilestone.mrsWithoutMilestone.publicReviewed.length +
              mrsWithoutMilestone.mrsWithoutMilestone.privateReviewed.length
            }})
          </span>
        </div>
        <svg
          class="w-6 h-6 transition-transform"
          :class="{ 'rotate-180': showMRsWithoutMilestone }"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>
      <div v-show="showMRsWithoutMilestone" class="space-y-4">
        <MergeRequestList
          v-if="
            mrsWithoutMilestone.mrsWithoutMilestone.publicAssigned.length ||
            mrsWithoutMilestone.mrsWithoutMilestone.privateAssigned.length
          "
          title="Assigned MRs Without Milestone"
          :mergeRequests="
            mrsWithoutMilestone.mrsWithoutMilestone.publicAssigned
          "
          :privateMergeRequests="
            mrsWithoutMilestone.mrsWithoutMilestone.privateAssigned
          "
        />
        <MergeRequestList
          v-if="
            mrsWithoutMilestone.mrsWithoutMilestone.publicAuthored.length ||
            mrsWithoutMilestone.mrsWithoutMilestone.privateAuthored.length
          "
          title="Authored MRs Without Milestone"
          :mergeRequests="
            mrsWithoutMilestone.mrsWithoutMilestone.publicAuthored
          "
          :privateMergeRequests="
            mrsWithoutMilestone.mrsWithoutMilestone.privateAuthored
          "
        />
        <MergeRequestList
          v-if="
            mrsWithoutMilestone.mrsWithoutMilestone.publicReviewed.length ||
            mrsWithoutMilestone.mrsWithoutMilestone.privateReviewed.length
          "
          title="Reviewed MRs Without Milestone"
          :mergeRequests="
            mrsWithoutMilestone.mrsWithoutMilestone.publicReviewed
          "
          :privateMergeRequests="
            mrsWithoutMilestone.mrsWithoutMilestone.privateReviewed
          "
        />
      </div>
    </div>
    <!-- Open MRs Section -->
    <button
      v-if="openMRs.hasOpenMRs"
      @click="showOpenMRs = !showOpenMRs"
      class="flex items-center justify-between w-full text-lg font-semibold text-neutral-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 mt-4"
    >
      <div class="flex flex-row">
        <span>Open Merge Requests</span
        ><span class="text-neutral-500 dark:text-neutral-400 ml-2">
          ({{
            openMRs.openMRsList.publicAssigned.length +
            openMRs.openMRsList.privateAssigned.length +
            openMRs.openMRsList.publicAuthored.length +
            openMRs.openMRsList.privateAuthored.length +
            openMRs.openMRsList.publicReviewed.length +
            openMRs.openMRsList.privateReviewed.length
          }})
        </span>
      </div>
      <svg
        class="w-6 h-6 transition-transform"
        :class="{ 'rotate-180': showOpenMRs }"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M19 9l-7 7-7-7"
        />
      </svg>
    </button>
    <div v-show="showOpenMRs" class="space-y-4 mt-2">
      <MergeRequestList
        v-if="
          openMRs.openMRsList.publicAssigned.length ||
          openMRs.openMRsList.privateAssigned.length
        "
        title="Open Assigned MRs"
        :mergeRequests="openMRs.openMRsList.publicAssigned"
        :privateMergeRequests="openMRs.openMRsList.privateAssigned"
      />
      <MergeRequestList
        v-if="
          openMRs.openMRsList.publicAuthored.length ||
          openMRs.openMRsList.privateAuthored.length
        "
        title="Open Authored MRs"
        :mergeRequests="openMRs.openMRsList.publicAuthored"
        :privateMergeRequests="openMRs.openMRsList.privateAuthored"
      />
      <MergeRequestList
        v-if="
          openMRs.openMRsList.publicReviewed.length ||
          openMRs.openMRsList.privateReviewed.length
        "
        title="Open Reviewed MRs"
        :mergeRequests="openMRs.openMRsList.publicReviewed"
        :privateMergeRequests="openMRs.openMRsList.privateReviewed"
      />
    </div>
  </div>
</template>
