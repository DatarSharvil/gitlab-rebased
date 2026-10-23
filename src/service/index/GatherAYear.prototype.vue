<script setup lang="ts">
// PROTOTYPE, throwaway: GatherAYear.vue's behaviour in the story treatment. It hands the run it
// reads to the surface, which draws it; the controls are GatherAYear's own.
import { computed, onUnmounted, ref, watch } from 'vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import RebasedFormSelect from '~/web/components/rebased/RebasedFormSelect.vue';
import { failureIn } from '../authorising/authorisation';
import { EVERY_SET } from '../gather/gathering';
import type { RunState } from '../running/queue';
import { waitingOnGitLab, type YearHeld, yearsToGather } from '../serving/yourYears';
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
  <div class="gl-mt-6">
    <template v-if="run?.state === 'queued'">
      <p class="gl-font-monospace gl-text-sm text-(--mute)">number {{ run.position }} in the queue</p>
      <p v-if="offersAGather && asked === thisYear" class="gl-mt-5 leading-[1.4] text-[clamp(17px,1.6vw,21px)]">
        <a href="/gather" class="gl-font-semibold text-(--ink) underline underline-offset-[3px]">Gather in browser</a>
      </p>
    </template>
    <template v-else-if="run?.state === 'running' || run?.state === 'waiting'">
      <p v-if="run.state === 'waiting'" class="max-w-[40ch] leading-[1.4] text-[clamp(17px,1.6vw,21px)]">
        {{ waitingOnGitLab(run.until) }}.
      </p>
      <p :class="['gl-font-monospace gl-text-sm text-(--mute)', run.state === 'waiting' && 'gl-mt-5']">
        {{ run.sets }} of {{ run.of }} record sets
      </p>
    </template>
    <template v-else>
      <RebasedButton v-if="run?.state === 'stored'" variant="confirm" :href="run.at" class="gl-mb-5">
        Open my {{ asked }}
      </RebasedButton>
      <div class="gl-flex gl-flex-wrap gl-items-center gl-gap-3">
        <RebasedFormSelect v-model="chosenYear" label="Year to gather" :options="yearChoices" />
        <RebasedButton variant="confirm" @click="askForARun(chosen)">{{ invitation }}</RebasedButton>
      </div>
    </template>
    <p v-if="failure" class="gl-mt-4 gl-text-sm gl-leading-16 gl-text-danger">{{ failure }}</p>
  </div>
</template>
