<script setup lang="ts">
import { createPinia } from "pinia";
import { computed, onMounted, ref } from "vue";
import type { z } from "zod";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import CalculationTooltip from "../CalculationTooltip.vue";
import CountUp from "../countup/countup.vue";
import { useDarkModeStore } from "../stores/darkMode";
import UserTitle from "../UserTitle.vue";

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
    darkModeStore.init();
});

const props = defineProps<{
    assignedMRs: z.infer<typeof mergeRequestsSchema>;
    authoredMRs: z.infer<typeof mergeRequestsSchema>;
    reviewedMRs: z.infer<typeof mergeRequestsSchema>;
    currentUser: string;
    instanceUrl: string;
}>();

const selectedType = ref<"authored" | "reviewed" | "assigned">("authored");
const includePrivate = ref(false);
const isDidYouKnowCollapsed = ref(true);
const selectedProject = ref<string>("all");

const hasPrivateMRs = computed(
    () =>
        props.assignedMRs.privateMergeRequests.length > 0 ||
        props.authoredMRs.privateMergeRequests.length > 0 ||
        props.reviewedMRs.privateMergeRequests.length > 0,
);

const projectOptions = computed(() => {
    const options = new Set<string>();
    options.add("all");

    const addProjectsFromMRs = (mrs: z.infer<typeof mergeRequestsSchema>) => {
        for (const mr of mrs.publicMergeRequests) {
            options.add(mr.projectFullPath);
        }
    };

    addProjectsFromMRs(props.assignedMRs);
    addProjectsFromMRs(props.authoredMRs);
    addProjectsFromMRs(props.reviewedMRs);

    return Array.from(options).sort();
});

const currentStats = computed(() => {
    const statsMap = {
        assigned: props.assignedMRs,
        reviewed: props.reviewedMRs,
        authored: props.authoredMRs,
    };
    return statsMap[selectedType.value];
});

const mergeRequests = computed(() => {
    const stats = currentStats.value;
    const publicMRs =
        selectedProject.value === "all"
            ? stats.publicMergeRequests
            : stats.publicMergeRequests.filter((mr) => mr.projectFullPath === selectedProject.value);

    const privateMRs = selectedProject.value === "all" && includePrivate.value ? stats.privateMergeRequests : [];

    return [...publicMRs, ...privateMRs];
});

const ciStats = computed(() => {
    const mrs = mergeRequests.value;
    const totalPipelines = mrs.reduce((acc, mr) => acc + mr.pipelineCount, 0);
    const totalJobs = mrs.reduce((acc, mr) => acc + mr.jobCount, 0);
    const totalPipelineDurationSeconds = mrs.reduce((acc, mr) => acc + mr.pipelineDuration, 0);
    const totalJobDurationSeconds = mrs.reduce((acc, mr) => acc + mr.jobDuration, 0);

    const jobStatusCounts = mrs.reduce(
        (acc, mr) => {
            for (const { status, count } of mr.jobStatusCounts) {
                acc[status] = (acc[status] || 0) + count;
            }
            return acc;
        },
        {} as Record<string, number>,
    );

    const successRate = jobStatusCounts.SUCCESS ? ((jobStatusCounts.SUCCESS / totalJobs) * 100).toFixed(1) : "0";

    // Estimate CO2 emissions using numbers from:
    // 1. https://www.green-coding.io/case-studies/carbon-cost-of-testing-pipelines/
    // 2. https://cloud.google.com/sustainability/region-carbon#data > us-east1
    const totalComputeHours = totalJobDurationSeconds / 3600;
    const estimatedKwhUsed = (totalComputeHours * 3.57) / 1000;
    const estimatedCO2Kg = estimatedKwhUsed * 0.56;

    function calculateSmartphoneCharges(kWh: number) {
        // Constants
        const kWhPerCharge = 0.019; // kWh per smartphone charge

        // Calculate number of charges
        const numberOfCharges = kWh / kWhPerCharge;

        // Round to whole number since we can't partially charge a phone
        return Math.floor(numberOfCharges);
    }

    function calculateCarKMDriven(kWh: number) {
        // Constants from EPA document
        // 3.93 x 10-4 metric tons CO2e/mile for gas vehicles
        const CO2_PER_MILE = 0.000393;
        // 3.94 × 10-4 metric tons CO2/kWh for electricity used
        const CO2_PER_KWH = 0.000394;

        // Calculate total CO2 from kWh
        const totalCO2 = kWh * CO2_PER_KWH;

        // Convert CO2 to equivalent miles driven
        const milesDriven = totalCO2 / CO2_PER_MILE;

        const milesToKm = milesDriven * 1.60934;

        // round to second decimal
        return milesToKm.toFixed(2);
    }

    function kwhToKgCO2(kWh: number) {
        // taken from https://www.green-coding.io/case-studies/carbon-cost-of-testing-pipelines/
        return (kWh * 442.1738473) / 1000;
    }

    const smartphoneCharges = calculateSmartphoneCharges(estimatedKwhUsed);
    const carKm = calculateCarKMDriven(estimatedKwhUsed);
    const kgCO2 = kwhToKgCO2(estimatedKwhUsed);

    return {
        totalPipelines,
        totalJobs,
        totalPipelineDurationSeconds,
        totalJobDurationSeconds,
        successRate,
        jobStatusCounts,
        estimatedCO2Kg,
        averagePipelineDuration: totalPipelines ? totalPipelineDurationSeconds / totalPipelines : 0,
        averageJobDuration: totalJobs ? totalJobDurationSeconds / totalJobs : 0,
        smartphoneCharges,
        carKm,
        kgCO2,
    };
});

const formatDuration = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
        return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
};
</script>

<template>
    <div
        class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-gl-card"
    >
        <div class="flex flex-col gap-4 mb-6">
            <UserTitle :current-user="props.currentUser" title="CI/CD Impact" :instance-url="props.instanceUrl" />
            <div class="flex flex-wrap gap-4 items-center">
                <!-- Project Filter -->
                <select
                    v-model="selectedProject"
                    class="bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg px-3 py-2 text-sm min-w-[150px] max-w-[300px] flex-shrink border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
                >
                    <option v-for="option in projectOptions" :key="option" :value="option">
                        {{ option === "all" ? "All Projects" : option }}
                    </option>
                </select>

                <!-- MR Type Tabs -->
                <div class="flex rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1">
                    <button
                        v-for="type in ['authored', 'reviewed', 'assigned']"
                        :key="type"
                        :class="[
                            'px-4 py-2 text-sm font-medium rounded-md transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                            selectedType === type
                                ? 'bg-blue-500 text-white shadow-sm'
                                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-700',
                        ]"
                        @click="selectedType = type as 'authored' | 'reviewed' | 'assigned'"
                    >
                        {{ type.charAt(0).toUpperCase() + type.slice(1) }}
                    </button>
                </div>

                <!-- Privacy Toggle -->
                <div v-if="hasPrivateMRs" class="flex items-center">
                    <label class="relative inline-flex items-center cursor-pointer">
                        <input v-model="includePrivate" type="checkbox" class="sr-only peer" />
                        <div
                            class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
                        ></div>
                        <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300 whitespace-nowrap"
                            >Include Private</span
                        >
                    </label>
                </div>
            </div>
        </div>

        <!-- Stats Grid -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
            <div
                class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
            >
                <h3 class="text-sm text-neutral-600 dark:text-neutral-400">Total Pipelines</h3>
                <p class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center">
                    <CountUp :end-val="ciStats.totalPipelines" :duration="1" />
                </p>
                <p class="text-sm text-neutral-600 dark:text-neutral-400">
                    Avg. Duration: {{ formatDuration(ciStats.averagePipelineDuration) }}
                </p>
            </div>
            <div
                class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
            >
                <h3 class="text-sm text-neutral-600 dark:text-neutral-400">Total Jobs</h3>
                <p class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center">
                    <CountUp :end-val="ciStats.totalJobs" :duration="1" />
                </p>
                <p class="text-sm text-neutral-600 dark:text-neutral-400">
                    Avg. Duration: {{ formatDuration(ciStats.averageJobDuration) }}
                </p>
            </div>
            <div
                class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
            >
                <h3 class="text-sm text-neutral-600 dark:text-neutral-400">Success Rate</h3>
                <p class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center">
                    <CountUp :end-val="Number(ciStats.successRate)" :duration="1" :decimal-places="1" />
                    <span class="ml-1">%</span>
                </p>
            </div>
        </div>

        <!-- Details Grid -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-8">
            <!-- Left Column -->
            <div class="space-y-4">
                <div
                    class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-md transition-all duration-200"
                >
                    <h3 class="text-sm text-neutral-600 dark:text-neutral-400 mb-4">Job Status Distribution</h3>
                    <div class="space-y-2">
                        <div
                            v-for="(count, status) in ciStats.jobStatusCounts"
                            :key="status"
                            class="flex items-center justify-between"
                        >
                            <span class="text-sm text-neutral-700 dark:text-neutral-300">{{ status }}</span>
                            <div class="flex items-center gap-2">
                                <div class="w-32 bg-neutral-200 dark:bg-neutral-600 rounded-full h-2">
                                    <div
                                        class="h-2 rounded-full"
                                        :class="{
                                            'bg-green-500': status === 'SUCCESS',
                                            'bg-red-500': status === 'FAILED',
                                            'bg-yellow-500': status === 'SKIPPED',
                                            'bg-blue-500': status === 'MANUAL',
                                            'bg-neutral-500': status === 'CANCELED',
                                        }"
                                        :style="`width: ${(count / ciStats.totalJobs) * 100}%`"
                                    ></div>
                                </div>
                                <span class="text-sm text-neutral-700 dark:text-neutral-300 flex items-center">
                                    <CountUp :end-val="count" :duration="2" />
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Total Pipeline Duration Card -->
                <div
                    class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-md transition-all duration-200"
                >
                    <h3 class="text-sm text-neutral-600 dark:text-neutral-400 mb-4">Total Pipeline Duration</h3>
                    <div class="text-center">
                        <div
                            class="inline-flex items-center justify-center w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900 mb-4"
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                class="h-5 w-5 text-blue-600 dark:text-blue-300"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                                />
                            </svg>
                        </div>
                        <p class="text-3xl font-bold text-blue-600 dark:text-blue-400">
                            {{ formatDuration(ciStats.totalPipelineDurationSeconds) }}
                        </p>
                        <p class="text-sm text-neutral-600 dark:text-neutral-400 mt-2">Total time spent in pipelines</p>
                    </div>
                </div>
            </div>

            <!-- Right Column (Environmental Impact) -->
            <div
                class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors"
            >
                <h3 class="text-sm text-neutral-600 dark:text-neutral-400 mb-4">Environmental Impact</h3>
                <div class="text-center">
                    <div
                        class="inline-flex items-center justify-center w-20 h-20 rounded-full bg-green-100 dark:bg-green-900 mb-4"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            class="h-10 w-10 text-green-600 dark:text-green-300"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                        >
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                            />
                        </svg>
                    </div>
                    <div class="space-y-4">
                        <div>
                            <p
                                class="text-3xl font-bold text-green-600 dark:text-green-400 flex justify-center items-center"
                            >
                                <CountUp :end-val="ciStats.kgCO2" :duration="1" :decimal-places="1" />
                                <span class="ml-1">kg</span>
                                <CalculationTooltip
                                    title="CO₂ Emissions Calculation"
                                    methodology="Based on cloud computing energy consumption with a factor of 442.17 gCO₂/kWh"
                                    source="https://www.green-coding.io/case-studies/carbon-cost-of-testing-pipelines/"
                                >
                                    CO₂
                                </CalculationTooltip>
                            </p>
                            <p class="text-sm text-neutral-600 dark:text-neutral-400 mt-2">Estimated CO₂ emissions</p>
                        </div>

                        <div class="flex justify-center space-x-8">
                            <div>
                                <p
                                    class="text-2xl font-bold text-blue-600 dark:text-blue-400 flex justify-center items-center"
                                >
                                    <CountUp :end-val="Number(ciStats.carKm)" :duration="2" :decimal-places="2" />
                                    <CalculationTooltip
                                        title="Car Kilometers Equivalent"
                                        methodology="Calculated using EPA's conversion factors: 3.93 x 10⁻⁴ metric tons CO₂e/mile for gas vehicles"
                                        source="https://www.epa.gov/energy/greenhouse-gas-equivalencies-calculator#results"
                                    >
                                        km
                                    </CalculationTooltip>
                                </p>
                                <p class="text-sm text-neutral-600 dark:text-neutral-400">Gas car kilometers</p>
                            </div>

                            <div>
                                <p
                                    class="text-2xl font-bold text-purple-600 dark:text-purple-400 flex justify-center items-center"
                                >
                                    <CountUp :end-val="ciStats.smartphoneCharges" :duration="2" />
                                    <CalculationTooltip
                                        title="Smartphone Charges"
                                        methodology="Based on average smartphone charge consumption of 0.019 kWh per full charge"
                                        source="https://www.research-bl.com/ci-cd-pipelines-good-software-development-practice-but-green/"
                                    >
                                        <div class="ml-1">charges</div>
                                    </CalculationTooltip>
                                </p>
                                <p class="text-sm text-neutral-600 dark:text-neutral-400">Smartphone charges</p>
                            </div>
                        </div>
                    </div>
                    <p class="text-xs text-neutral-500 dark:text-neutral-400 mt-4">
                        Based on average cloud computing energy consumption
                    </p>
                </div>
            </div>
        </div>

        <div class="text-sm text-neutral-600 dark:text-neutral-400">
            <p class="mb-2">
                This dashboard shows your CI/CD pipeline statistics and their estimated environmental impact. The CO₂
                emissions are calculated using data from the
                <a
                    href="https://www.green-coding.io/case-studies/carbon-cost-of-testing-pipelines/"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-green-600 dark:text-green-400 hover:underline inline-flex items-center"
                >
                    Green Coding
                    <svg class="w-4 h-4 ml-1" viewBox="0 0 20 20" fill="currentColor">
                        <path
                            d="M11 3a1 1 0 100 2h2.586l-6.293 6.293a1 1 0 101.414 1.414L15 6.414V9a1 1 0 102 0V4a1 1 0 00-1-1h-5z"
                        />
                        <path
                            d="M5 5a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2v-3a1 1 0 10-2 0v3H5V7h3a1 1 0 000-2H5z"
                        />
                    </svg>
                </a>
                and
                <a
                    href="https://www.research-bl.com/ci-cd-pipelines-good-software-development-practice-but-green/?utm_source=chatgpt.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-green-600 dark:text-green-400 hover:underline inline-flex items-center"
                >
                    BL Research
                    <svg class="w-4 h-4 ml-1" viewBox="0 0 20 20" fill="currentColor">
                        <path
                            d="M11 3a1 1 0 100 2h2.586l-6.293 6.293a1 1 0 101.414 1.414L15 6.414V9a1 1 0 102 0V4a1 1 0 00-1-1h-5z"
                        />
                        <path
                            d="M5 5a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2v-3a1 1 0 10-2 0v3H5V7h3a1 1 0 000-2H5z"
                        />
                    </svg>
                </a>
                studies.
            </p>
            <p>
                💡 Tip: Optimize your pipelines by removing unnecessary jobs and using efficient caching to reduce both
                computation time and environmental impact.
            </p>
        </div>

        <!-- New Article Reference Section -->
        <div class="mt-6 p-4 bg-white dark:bg-neutral-900/50 rounded-lg">
            <button
                class="w-full flex items-center justify-between text-sm font-medium text-neutral-700 dark:text-neutral-300"
                @click="isDidYouKnowCollapsed = !isDidYouKnowCollapsed"
            >
                <span>Did you know? Pipeline Energy Impact</span>
                <svg
                    class="w-5 h-5 transition-transform duration-200"
                    :class="{ 'rotate-180': !isDidYouKnowCollapsed }"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                >
                    <path
                        fill-rule="evenodd"
                        d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
                        clip-rule="evenodd"
                    />
                </svg>
            </button>
            <div
                v-show="!isDidYouKnowCollapsed"
                class="mt-2 text-sm text-neutral-600 dark:text-neutral-400 space-y-2 transition-all duration-200"
            >
                <p>
                    A study of five CI/CD pipelines running every 10 minutes consumed 7,920 joules daily - enough energy
                    to charge a smartphone for 26 minutes. Over two months, this increased to 475,200 joules, equivalent
                    to running a laptop for about 2 hours and 38 minutes.
                </p>
                <p>
                    Annually, pipelines running at 10-minute intervals could consume 2,851,200 joules - comparable to
                    driving 4 kilometers in an electric car.
                </p>
                <p class="mt-4">
                    <a
                        href="https://www.research-bl.com/ci-cd-pipelines-good-software-development-practice-but-green/?utm_source=chatgpt.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-green-600 dark:text-green-400 hover:underline inline-flex items-center"
                    >
                        Read more about CI/CD ecological impact
                        <svg class="w-4 h-4 ml-1" viewBox="0 0 20 20" fill="currentColor">
                            <path
                                d="M11 3a1 1 0 100 2h2.586l-6.293 6.293a1 1 0 101.414 1.414L15 6.414V9a1 1 0 102 0V4a1 1 0 00-1-1h-5z"
                            />
                            <path
                                d="M5 5a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2v-3a1 1 0 10-2 0v3H5V7h3a1 1 0 000-2H5z"
                            />
                        </svg>
                    </a>
                </p>
            </div>
        </div>
    </div>
</template>
