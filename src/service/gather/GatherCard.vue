<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { type Application, failureIn } from '../authorising/authorisation';
import { authorisationIn, browser } from '../authorising/browser';
import SignedInAs from '../authorising/SignedInAs.vue';
import { useViewer } from '../authorising/useViewer';
import {
  EVERY_SET,
  figuresIn,
  firstFigureMs,
  gatherInBrowser,
  readingAs,
  seconds,
  stillToCome,
  titleOf,
} from './gathering';
import { reportIn, sendReport } from './sending';
import type { Run } from './shelf';
import { shelf } from './shelf';

interface Props {
  application?: Application;
}

const props = defineProps<Props>();

const { viewer, asking, signIn } = useViewer(props.application);

/** The year a gather reads. Choosing another one is #183, so this page has no control for it. */
const year = new Date().getFullYear();

const run = ref<Run>();
const gathering = ref(false);
const firstFigure = computed(() => (run.value === undefined ? undefined : firstFigureMs(run.value)));

/**
 * How long this page's own run has been going. A run is minutes and the graph is most of it, so
 * there is a stretch near the end where nothing arrives — and a page with no clock on it is one a
 * reader reloads, which is the one thing that costs them the run.
 */
const runningMs = ref(0);
let counting: ReturnType<typeof setInterval> | undefined;

const COUNT_EVERY_MS = 200;

const countFrom = (startedAt: number): void => {
  clearInterval(counting);
  runningMs.value = 0;
  counting = setInterval(() => {
    runningMs.value = Date.now() - startedAt;
  }, COUNT_EVERY_MS);
};

onUnmounted(() => clearInterval(counting));

/**
 * Taken off the shelf once, when the instance says who is looking. Never cleared: an authorisation
 * that runs out mid-run signs the viewer out, and that is the moment the figures matter most.
 */
watch(viewer, async (signedIn) => {
  if (signedIn === undefined || run.value !== undefined) return;
  run.value = await shelf().taken(signedIn.id, year);
});

const start = async (): Promise<void> => {
  const held = authorisationIn(browser().jar);
  const who = viewer.value;

  if (props.application === undefined || who === undefined || held === undefined) return;

  gathering.value = true;
  countFrom(Date.now());
  try {
    const whose = { account: who.id, username: who.username, year, instanceUrl: props.application.instanceUrl };

    await gatherInBrowser(whose, readingAs(props.application, held), shelf(), (filling) => {
      run.value = filling;
    });
  } catch (cause) {
    // Narrated where the rest of the run is. The shelf refusing to keep a gather is the only
    // failure that reaches here, and the card reports none.
    console.error(failureIn(cause));
  } finally {
    clearInterval(counting);
    gathering.value = false;
  }
};

/**
 * Whether there is a whole report here to send. A run that stopped short is a page of figures and
 * not a report: the service takes every file or none, so the button is absent rather than refused.
 */
const whole = computed(() => !gathering.value && run.value !== undefined && reportIn(run.value) !== undefined);

const sending = ref(false);
const served = ref<string>();
const refusal = ref<string>();

/**
 * Sent from here rather than as the run ends, because publishing is the reader's decision: the
 * gather is theirs until they say otherwise, and a run they stopped to look at is one they may not
 * want a URL for.
 */
const publish = async (): Promise<void> => {
  const held = authorisationIn(browser().jar);

  if (run.value === undefined || held === undefined) return;

  sending.value = true;
  refusal.value = undefined;
  try {
    served.value = await sendReport(run.value, held);
  } catch (cause) {
    refusal.value = failureIn(cause);
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <div
    class="w-full max-w-2xl rounded-2xl border border-neutral-200 bg-white p-6 text-left shadow-xl dark:border-neutral-800 dark:bg-neutral-950"
  >
    <h1 class="text-xl font-semibold text-neutral-900 dark:text-white">Gather your {{ year }}</h1>

    <p v-if="!application" class="mt-4 text-sm text-neutral-600 dark:text-neutral-300">
      No sign-in here, so no gather either. A report is served at <code>/&lt;username&gt;/&lt;year&gt;</code>.
    </p>

    <div v-else-if="asking" class="mt-6 text-sm text-neutral-500 dark:text-neutral-400">One moment…</div>

    <template v-else>
      <SignedInAs v-if="viewer" :viewer="viewer" class="mt-6" />

      <div v-else class="mt-6">
        <button
          type="button"
          class="rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
          @click="signIn"
        >
          Sign in with GitLab
        </button>
      </div>

      <button
        v-if="viewer"
        type="button"
        class="mt-4 rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
        :disabled="gathering"
        @click="start"
      >
        {{ gathering ? 'Gathering…' : `Gather my ${year}` }}
      </button>
    </template>

    <section v-if="run" class="mt-6 border-t border-neutral-200 pt-5 dark:border-neutral-800">
      <h2 class="text-sm font-semibold text-neutral-900 dark:text-white">@{{ run.username }} · {{ run.year }}</h2>

      <dl class="mt-2 flex flex-wrap gap-x-6 text-sm text-neutral-500 dark:text-neutral-400">
        <div class="flex gap-2">
          <dt>Record sets</dt>
          <dd class="font-semibold text-neutral-900 dark:text-white">{{ run.arrivals.length }} of {{ EVERY_SET }}</dd>
        </div>
        <div v-if="firstFigure !== undefined" class="flex gap-2">
          <dt>First figure after</dt>
          <dd class="font-semibold text-neutral-900 dark:text-white">{{ seconds(firstFigure) }}</dd>
        </div>
        <div v-if="gathering" class="flex gap-2">
          <dt>Running</dt>
          <dd class="font-semibold text-neutral-900 dark:text-white">{{ seconds(runningMs) }}</dd>
        </div>
        <div v-else-if="run.endedMs !== undefined" class="flex gap-2">
          <dt>{{ run.failure ? 'Stopped after' : 'Whole run' }}</dt>
          <dd class="font-semibold text-neutral-900 dark:text-white">{{ seconds(run.endedMs) }}</dd>
        </div>
      </dl>

      <ol class="mt-4 space-y-3">
        <li v-for="arrival of run.arrivals" :key="arrival.name">
          <h3 class="text-sm font-medium text-neutral-900 dark:text-white">{{ titleOf(arrival.name) }}</h3>
          <ul class="mt-1 flex flex-wrap gap-x-4 text-sm text-neutral-600 dark:text-neutral-300">
            <li v-for="tally of figuresIn(arrival.records)" :key="tally.label">
              <span class="font-semibold text-neutral-900 dark:text-white">{{ tally.count }}</span>
              {{ tally.label }}
            </li>
          </ul>
        </li>
        <!-- Named while the run is going, so the stretch where nothing arrives is a wait with
             something in it rather than a page that has stopped. -->
        <li v-for="name of gathering ? stillToCome(run) : []" :key="name">
          <h3 class="text-sm font-medium text-neutral-400 dark:text-neutral-600">{{ titleOf(name) }}</h3>
        </li>
      </ol>

      <div v-if="whole" class="mt-5">
        <a
          v-if="served"
          :href="served"
          class="inline-block rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
        >
          Open my {{ run.year }}
        </a>
        <button
          v-else
          type="button"
          class="rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
          :disabled="sending"
          @click="publish"
        >
          {{ sending ? 'Publishing…' : 'Publish my report' }}
        </button>
        <p v-if="refusal" class="mt-3 text-sm text-neutral-600 dark:text-neutral-300">{{ refusal }}</p>
      </div>
    </section>
  </div>
</template>
