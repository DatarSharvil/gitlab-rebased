<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue';
import RebasedButton from '~/web/components/RebasedButton/RebasedButton.vue';
import RebasedFormSelect from '~/web/components/RebasedFormSelect/RebasedFormSelect.vue';
import { failureIn } from '../authorising/authorisation';
import type { RunState } from '../running/queue';
import { waitingOnGitLab, type YearHeld, yearsToGather } from '../serving/yourYears';

interface Props {
  joinedAt: string;
  years: readonly YearHeld[];
  offersAGather?: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{ stored: [] }>();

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

/** A deploy restarts the service under a run, so a poll goes unanswered for as long as one takes. */
const UNANSWERED_FOR_AT_MOST = 120;

let polling: ReturnType<typeof setTimeout> | undefined;

let unanswered = 0;

onUnmounted(() => clearTimeout(polling));

const askTheQueue = async (year: number, init?: RequestInit): Promise<void> => {
  let unavailable = true;

  failure.value = undefined;
  try {
    const answer = await fetch('/runs', init);

    unavailable = answer.status >= 500;
    // A service that restarted has forgotten which run this session asked for; asking again finds it.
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
  <div class="gl-mt-5 gl-text-base gl-leading-20 gl-text-subtle">
    <p v-if="run?.state === 'queued'">
      Your {{ asked }} is number {{ run.position }} in the queue.
      <a v-if="offersAGather && asked === thisYear" href="/gather" class="gl-font-bold gl-text-link">
        Gather in browser
      </a>
    </p>
    <p v-else-if="run?.state === 'running' || run?.state === 'waiting'">
      Gathering your {{ asked }}: {{ run.sets }} of {{ run.of }} record sets.
      <template v-if="run.state === 'waiting'">{{ waitingOnGitLab(run.until) }}.</template>
    </p>
    <template v-else>
      <RebasedButton v-if="run?.state === 'stored'" variant="confirm" :href="run.at" class="gl-mb-4">
        Open my {{ asked }}
      </RebasedButton>
      <div class="gl-flex gl-items-center gl-gap-3">
        <RebasedFormSelect v-model="chosenYear" label="Year to gather" :options="yearChoices" />
        <RebasedButton variant="confirm" @click="askForARun(chosen)">{{ invitation }}</RebasedButton>
      </div>
    </template>
    <p v-if="failure" class="gl-mt-3 gl-text-sm gl-leading-16 gl-text-danger">{{ failure }}</p>
  </div>
</template>
