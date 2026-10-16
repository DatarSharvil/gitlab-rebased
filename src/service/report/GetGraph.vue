<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { type Application, failureIn } from '../authorising/authorisation';
import { useViewer } from '../authorising/useViewer';
import type { RunState } from '../running/queue';
import { waitingOnGitLab } from '../serving/yourYears';

interface Props {
  application?: Application;
  account?: number;
  year: string;
  requests: number;
}

const props = defineProps<Props>();

const { viewer, asking } = useViewer(() => props.application);

const theirs = computed(() => viewer.value !== undefined && viewer.value.id === props.account);

const run = ref<RunState>();

const failure = ref<string>();

const ASK_EVERY_MS = 1000;

let polling: ReturnType<typeof setTimeout> | undefined;

onUnmounted(() => clearTimeout(polling));

const askTheQueue = async (init?: RequestInit): Promise<void> => {
  failure.value = undefined;
  try {
    const answer = await fetch(init ? '/runs' : `/runs?graph=${props.year}`, init);

    // A service that restarted has forgotten which run this session asked for; asking again finds it.
    if (!init && answer.status === 404) {
      if (run.value) await getGraph();
      return;
    }
    const read = await answer.json();

    if (!answer.ok) throw new Error(read.refused);
    if (read.state === 'stored') {
      if (run.value) location.reload();
      return;
    }
    run.value = read as RunState;
    if (run.value.state !== 'stopped') polling = setTimeout(() => void askTheQueue(), ASK_EVERY_MS);
  } catch (cause) {
    failure.value = failureIn(cause);
  }
};

const getGraph = (): Promise<void> =>
  askTheQueue({
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ year: Number(props.year), graph: true }),
  });

watch(theirs, (isTheirs) => {
  if (isTheirs) void askTheQueue();
});
</script>

<template>
  <div class="gl-max-w-62 gl-text-center gl-text-default">
    <template v-if="!asking && theirs">
      <p v-if="run?.state === 'queued'">Your graph is number {{ run.position }} in the queue.</p>
      <p v-else-if="run?.state === 'running' || run?.state === 'waiting'">
        Gathering your graph.
        <template v-if="run.state === 'waiting'">{{ waitingOnGitLab(run.until) }}.</template>
      </p>
      <template v-else>
        <p v-if="run?.state === 'stopped'">Gathering your graph stopped.</p>
        <p v-else>No graph of your {{ year }} is gathered yet.</p>
        <p class="gl-mt-3 gl-text-base gl-leading-20 gl-text-subtle">
          It takes about {{ requests }} requests to GitLab.
        </p>
        <button
          type="button"
          class="gl-mt-5 gl-rounded-lg bg-(--gl-button-confirm-primary-background-color-default) gl-px-5 gl-py-3 gl-text-base gl-leading-20 gl-font-bold text-(--gl-button-confirm-primary-foreground-color-default) hover:bg-(--gl-button-confirm-primary-background-color-hover)"
          @click="getGraph"
        >
          {{ run?.state === 'stopped' ? 'Ask again' : 'Get Graph' }}
        </button>
      </template>
      <p v-if="failure" class="gl-mt-3 gl-text-sm gl-leading-16 gl-text-danger">{{ failure }}</p>
    </template>
    <p v-else-if="!asking">No graph was gathered yet.</p>
  </div>
</template>
