<script setup lang="ts">
// PROTOTYPE, throwaway: GatherAYear.vue's behaviour in the story treatment. It hands the run it
// reads to the surface, which draws it; the controls are GatherAYear's own.
import { computed, onUnmounted, ref, watch } from 'vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import RebasedFormSelect from '~/web/components/rebased/RebasedFormSelect.vue';
import { failureIn } from '../authorising/authorisation';
import { EVERY_SET, seconds } from '../gather/gathering';
import type { RunState } from '../running/queue';
import { waitingOnGitLab, type YearHeld, yearsToGather } from '../serving/yourYears';
import GatherSets from './GatherSets.prototype.vue';
import { type Gathering, gatheringOf } from './storyLights.prototype';

interface Props {
  joinedAt: string;
  years: readonly YearHeld[];
  offersAGather?: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{ stored: []; gathering: [year: number, gathering: Gathering] }>();

const thisYear = new Date().getUTCFullYear();

const offered = computed(() => yearsToGather(props.joinedAt, Date.now()));

const yearChoices = computed(() => offered.value.map((year) => ({ value: String(year), text: String(year) })));

const chosen = ref(thisYear);

const chosenYear = computed({
  get: () => String(chosen.value),
  set: (year: string) => {
    chosen.value = Number(year);
  },
});

const asked = ref(thisYear);

const run = ref<RunState>();

const failure = ref<string>();

const ASK_EVERY_MS = 1000;

const UNANSWERED_FOR_AT_MOST = 120;

let polling: ReturnType<typeof setTimeout> | undefined;

let unanswered = 0;

onUnmounted(() => clearTimeout(polling));

let lastOf = EVERY_SET;

// INVENTED for the look, as the reference has them: a server run reports neither which sets
// arrived nor their records, nor its requests.
const INVENTED_SETS: readonly (readonly [name: string, records: number])[] = [
  ['run_capabilities', 1],
  ['user_info', 1],
  ['user_details', 25],
  ['authored_merge_requests', 138],
  ['reviewed_merge_requests', 94],
  ['assigned_merge_requests', 47],
  ['issues', 176],
  ['epics', 19],
  ['contributions', 1033],
];
const INVENTED_REQUESTS = [0, 1, 2, 9, 21, 38, 53, 72, 96, 121];

const NAMES = INVENTED_SETS.map(([name]) => name);

const arrived = computed(() => {
  const now = run.value;
  if (now?.state === 'stored') return INVENTED_SETS.length;
  if (now?.state === 'running' || now?.state === 'waiting') return Math.min(now.sets, INVENTED_SETS.length);
  return 0;
});

const counts = computed(() => INVENTED_SETS.map(([, records], index) => (index < arrived.value ? records : undefined)));

const current = computed(() =>
  (run.value?.state === 'running' || run.value?.state === 'waiting') && arrived.value < NAMES.length
    ? arrived.value
    : undefined,
);

const share = computed(() => {
  const now = run.value;
  if (now?.state === 'stored') return 1;
  if (now?.state === 'running' || now?.state === 'waiting') return now.of > 0 ? Math.min(1, now.sets / now.of) : 0;
  return 0;
});

const requests = computed(() => INVENTED_REQUESTS[Math.min(arrived.value, INVENTED_REQUESTS.length - 1)] ?? 0);

const startedAt = ref<number>();
const elapsedMs = ref(0);
let ticking: ReturnType<typeof setInterval> | undefined;

watch(run, (now) => {
  const going = now?.state === 'running' || now?.state === 'waiting';
  if (going && startedAt.value === undefined) {
    startedAt.value = Date.now();
    ticking = setInterval(() => {
      elapsedMs.value = Date.now() - (startedAt.value ?? Date.now());
    }, 100);
  }
  if (!going) clearInterval(ticking);
});

onUnmounted(() => clearInterval(ticking));

const LARGE = 'min-h-[44px]! px-[22px]! text-[15px]! font-[600]!';

watch(
  [run, asked],
  () => {
    if (run.value?.state === 'running' || run.value?.state === 'waiting') lastOf = run.value.of;
    emit('gathering', asked.value, gatheringOf(run.value, lastOf));
  },
  { immediate: true },
);

const askTheQueue = async (year: number, init?: RequestInit): Promise<void> => {
  let unavailable = true;

  failure.value = undefined;
  try {
    const answer = await fetch('/runs', init);

    unavailable = answer.status >= 500;
    if (init === undefined && answer.status === 404) return await askForARun(year);
    const read = await answer.json();

    if (!answer.ok) throw new Error(read.refused);
    unanswered = 0;
    asked.value = year;
    run.value = read as RunState;
    if (run.value.state === 'queued' || run.value.state === 'running' || run.value.state === 'waiting') {
      polling = setTimeout(() => void askTheQueue(year), ASK_EVERY_MS);
    }
    if (run.value.state === 'stored') emit('stored');
  } catch (cause) {
    unanswered += 1;
    if (init === undefined && unavailable && unanswered < UNANSWERED_FOR_AT_MOST) {
      polling = setTimeout(() => void askTheQueue(year), ASK_EVERY_MS);
      return;
    }
    unanswered = 0;
    if (run.value?.state !== 'stored') run.value = undefined;
    failure.value = failureIn(cause);
  }
};

const askForARun = (year: number): Promise<void> =>
  askTheQueue(year, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ year }),
  });

const invitation = computed(() => {
  if (run.value?.state === 'stopped' && chosen.value === asked.value) return `Your ${asked.value} stopped. Ask again`;
  const held = props.years.some(({ year }) => year === String(chosen.value));

  return held ? `Gather my ${chosen.value} again` : `Gather my ${chosen.value}`;
});
</script>

<template>
  <div>
    <GatherSets
      v-if="run && run.state !== 'stopped'"
      :names="NAMES"
      :counts="counts"
      :current="current"
      :held="run.state === 'waiting'"
      :share="share"
    >
      <template v-if="run.state === 'queued'">
        <span>number {{ run.position }} in the queue</span>
        <a
          v-if="offersAGather && asked === thisYear"
          href="/gather"
          class="gl-font-monospace text-(--ink) underline underline-offset-[3px]"
        >
          Gather in browser
        </a>
      </template>
      <template v-else>
        <span v-if="run.state === 'waiting'" class="text-[rgb(255,138,58)]">{{ waitingOnGitLab(run.until) }}</span>
        <span v-else-if="run.state === 'running'">{{ run.sets }} of {{ run.of }} record sets</span>
        <span v-else>{{ NAMES.length }} of {{ NAMES.length }} record sets</span>
        <span>{{ requests }} requests</span>
        <span v-if="startedAt !== undefined">{{ seconds(elapsedMs) }}</span>
        <RebasedButton v-if="run.state === 'stored'" variant="confirm" :href="run.at" :class="LARGE">
          Open my {{ asked }}
        </RebasedButton>
      </template>
    </GatherSets>
    <div v-else class="gl-mt-7 gl-flex gl-flex-wrap gl-items-center gl-gap-3 [&_select]:min-h-[44px]!">
      <RebasedFormSelect v-model="chosenYear" label="Year to gather" :options="yearChoices" />
      <RebasedButton variant="confirm" :class="LARGE" @click="askForARun(chosen)">{{ invitation }}</RebasedButton>
    </div>
    <p v-if="failure" class="gl-mt-4 gl-text-sm gl-leading-16 gl-text-danger">{{ failure }}</p>
  </div>
</template>
