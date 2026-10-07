<script setup lang="ts">
import { onUnmounted, ref } from 'vue';
import { failureIn } from '../authorising/authorisation';
import type { RunState } from '../running/queue';

interface Props {
  year: number;
  offersAGather?: boolean;
}

const props = defineProps<Props>();

const run = ref<RunState>();

const failure = ref<string>();

const ASK_EVERY_MS = 1000;

/** A deploy restarts the service under a run, so a poll goes unanswered for as long as one takes. */
const UNANSWERED_FOR_AT_MOST = 120;

let polling: ReturnType<typeof setTimeout> | undefined;

let unanswered = 0;

onUnmounted(() => clearTimeout(polling));

const askTheQueue = async (init?: RequestInit): Promise<void> => {
  let unavailable = true;

  failure.value = undefined;
  try {
    const answer = await fetch('/runs', init);

    unavailable = answer.status >= 500;
    // A service that restarted has forgotten which run this session asked for; asking again finds it.
    if (init === undefined && answer.status === 404) return await askForARun();
    const read = await answer.json();

    if (!answer.ok) throw new Error(read.refused);
    unanswered = 0;
    run.value = read as RunState;
    if (run.value.state === 'queued' || run.value.state === 'running') {
      polling = setTimeout(() => void askTheQueue(), ASK_EVERY_MS);
    }
  } catch (cause) {
    unanswered += 1;
    if (init === undefined && unavailable && unanswered < UNANSWERED_FOR_AT_MOST) {
      polling = setTimeout(() => void askTheQueue(), ASK_EVERY_MS);
      return;
    }
    unanswered = 0;
    run.value = undefined;
    failure.value = failureIn(cause);
  }
};

const askForARun = (): Promise<void> =>
  askTheQueue({
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ year: props.year }),
  });
</script>

<template>
  <div class="mt-4 text-sm text-neutral-600 dark:text-neutral-300">
    <a
      v-if="run?.state === 'stored'"
      :href="run.at"
      class="inline-block rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
    >
      Open my {{ year }}
    </a>
    <p v-else-if="run?.state === 'queued'">
      Your {{ year }} is number {{ run.position }} in the queue.
      <a v-if="offersAGather" href="/gather" class="font-semibold text-orange-600">Gather in browser</a>
    </p>
    <p v-else-if="run?.state === 'running'">Gathering your {{ year }}: {{ run.sets }} of {{ run.of }} record sets.</p>
    <button
      v-else
      type="button"
      class="rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
      @click="askForARun"
    >
      {{ run?.state === 'stopped' ? 'The run stopped. Ask again' : `Gather my ${year}` }}
    </button>
    <p v-if="failure" class="mt-2 text-xs text-red-600 dark:text-red-400">{{ failure }}</p>
  </div>
</template>
