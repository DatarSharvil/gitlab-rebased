<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue';
import type { Kind } from '~/shared/publishing';
import { type Application, failureIn } from '../authorising/authorisation';
import SignedInAs from '../authorising/SignedInAs.vue';
import { useViewer } from '../authorising/useViewer';
import type { RunState } from '../running/queue';
import { theirReports } from '../serving/theirReports';

interface Props {
  application?: Application;
  gathers?: Kind;
}

const props = defineProps<Props>();

const { viewer, asking, failure, signIn, signOut } = useViewer(() => props.application);

const years = ref<string[]>();

watch(viewer, async (signedIn) => {
  years.value = signedIn === undefined ? undefined : await theirReports(signedIn.username);
});

const year = new Date().getUTCFullYear();

const run = ref<RunState>();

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
  askTheQueue({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ year }) });
</script>

<template>
  <div
    class="w-full max-w-lg rounded-2xl border border-neutral-200 bg-white p-6 text-left shadow-xl dark:border-neutral-800 dark:bg-neutral-950"
  >
    <h1 class="text-xl font-semibold text-neutral-900 dark:text-white">GitLab Rebased</h1>

    <p v-if="!application" class="mt-4 text-sm text-neutral-600 dark:text-neutral-300">
      No sign-in here. A report is served at <code>/&lt;username&gt;/&lt;year&gt;</code>.
    </p>

    <div v-else-if="asking" class="mt-6 text-sm text-neutral-500 dark:text-neutral-400">One moment…</div>

    <div v-else-if="viewer" class="mt-6">
      <SignedInAs :viewer="viewer" />

      <div v-if="years === undefined" class="mt-5 text-sm text-neutral-500 dark:text-neutral-400">
        Looking for your Rebased…
      </div>
      <template v-else>
        <div v-if="years.length > 0" class="mt-5 flex flex-wrap gap-2">
          <a
            v-for="held of years"
            :key="held"
            :href="`/${viewer.username}/${held}`"
            class="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
          >
            Open my {{ held }}
          </a>
        </div>
        <div v-else class="mt-5 text-sm text-neutral-600 dark:text-neutral-300">
          There is no Rebased here for <strong>@{{ viewer.username }}</strong> yet.
        </div>

        <div v-if="!years.includes(String(year))" class="mt-4 text-sm text-neutral-600 dark:text-neutral-300">
          <a
            v-if="run?.state === 'stored'"
            :href="run.at"
            class="inline-block rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
          >
            Open my {{ year }}
          </a>
          <p v-else-if="run?.state === 'queued'">
            Your {{ year }} is number {{ run.position }} in the queue.
            <a v-if="gathers === 'public report'" href="/gather" class="font-semibold text-orange-600"
              >Gather in browser</a
            >
          </p>
          <p v-else-if="run?.state === 'running'">
            Gathering your {{ year }}: {{ run.sets }} of {{ run.of }} record sets.
          </p>
          <button
            v-else
            type="button"
            class="rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
            @click="askForARun"
          >
            {{ run?.state === 'stopped' ? 'The run stopped. Ask again' : `Gather my ${year}` }}
          </button>
        </div>
        <a
          v-else-if="gathers === 'private part'"
          href="/gather"
          class="mt-4 inline-block text-sm font-semibold text-orange-600"
          >Add my private work</a
        >
      </template>

      <button
        type="button"
        class="mt-5 text-sm font-medium text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-200"
        @click="signOut"
      >
        Sign out
      </button>
    </div>

    <div v-else class="mt-6">
      <button
        type="button"
        class="rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
        @click="signIn"
      >
        Sign in with GitLab
      </button>
    </div>

    <p v-if="failure" class="mt-4 text-xs text-red-600 dark:text-red-400">{{ failure }}</p>
  </div>
</template>
