<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import RebasedFormSelect from '~/web/components/rebased/RebasedFormSelect.vue';
import { css, ORANGE } from '~/web/index/palette';
import { failureIn } from '../authorising/authorisation';
import type { RunState } from '../running/queue';
import { waitingOnGitLab, type YearHeld, yearsToGather } from '../serving/yourYears';
import GatherSets from '../surface/GatherSets.vue';
import { type Gathering, gatheringOf, REST, shareOf } from '../surface/storyLights';
import type { Treatment } from '../surface/treatment';

interface Props {
  joinedAt: string;
  years: readonly YearHeld[];
  offersAGather?: boolean;
  treatment?: Treatment;
}

const props = defineProps<Props>();

const emit = defineEmits<{ stored: []; gathering: [year: number, gathering: Gathering] }>();

const thisYear = new Date().getUTCFullYear();

const ORANGE_INK = css(ORANGE);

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

const drawn = ref<Gathering>(REST);

watch(run, (now) => {
  drawn.value = gatheringOf(now, drawn.value);
  emit('gathering', asked.value, drawn.value);
});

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
  <div :class="treatment === 'new' && 'rb-pass'">
    <GatherSets v-if="run && run.state !== 'stopped'" :share="shareOf(drawn)" :treatment="treatment">
      <span v-if="run.state === 'queued'">number {{ run.position }} in the queue</span>
      <template v-else-if="run.state === 'running' || run.state === 'waiting'">
        <span>{{ run.sets }} of {{ run.of }} record sets</span>
        <span v-if="run.state === 'waiting' && treatment === 'new'" class="held">{{ waitingOnGitLab(run.until) }}</span>
        <span v-else-if="run.state === 'waiting'" :style="{ color: ORANGE_INK }">{{ waitingOnGitLab(run.until) }}</span>
      </template>
      <template #beside>
        <a
          v-if="run.state === 'queued' && offersAGather && asked === thisYear"
          href="/gather"
          class="gl-font-bold gl-text-link"
        >
          Gather in browser
        </a>
        <RebasedButton v-if="run.state === 'stored'" variant="confirm" :href="run.at">
          Open my {{ asked }}
        </RebasedButton>
      </template>
    </GatherSets>
    <div
      v-if="!run || run.state === 'stopped' || run.state === 'stored'"
      :class="treatment === 'new' ? 'rb-ask' : 'gl-mt-7 gl-flex gl-flex-wrap gl-items-center gl-gap-3'"
    >
      <RebasedFormSelect v-model="chosenYear" label="Year to gather" :options="yearChoices" />
      <RebasedButton variant="confirm" @click="askForARun(chosen)">{{ invitation }}</RebasedButton>
    </div>
    <p
      v-if="failure"
      :class="[treatment === 'new' ? 'rb-failure' : 'gl-mt-4 gl-text-sm gl-leading-16', 'gl-text-danger']"
    >
      {{ failure }}
    </p>
  </div>
</template>
