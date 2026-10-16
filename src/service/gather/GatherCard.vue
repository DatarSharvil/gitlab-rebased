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
import { type Run, shelf } from './shelf';

interface Props {
  application?: Application;
}

const props = defineProps<Props>();

const { viewer, asking, signIn, askToGather } = useViewer(() => props.application);

const year = new Date().getFullYear();

const run = ref<Run>();
const gathering = ref(false);
const firstFigure = computed(() => (run.value === undefined ? undefined : firstFigureMs(run.value)));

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

const heldHere = ref(false);

const heldNow = () => {
  const held = authorisationIn(browser().tab);

  heldHere.value = viewer.value !== undefined && held !== undefined;
  return held;
};

watch(viewer, async (signedIn) => {
  heldNow();
  if (signedIn === undefined || run.value !== undefined) return;
  run.value = await shelf().taken(signedIn.id, year);
});

const start = async (): Promise<void> => {
  const held = heldNow();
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
    console.error(failureIn(cause));
  } finally {
    clearInterval(counting);
    gathering.value = false;
  }
};

const whole = computed(() => !gathering.value && run.value !== undefined && reportIn(run.value) !== undefined);

const sending = ref(false);
const served = ref<string>();
const refusal = ref<string>();

const publish = async (): Promise<void> => {
  if (run.value === undefined) return;

  sending.value = true;
  refusal.value = undefined;
  try {
    served.value = await sendReport(run.value);
  } catch (cause) {
    refusal.value = failureIn(cause);
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <div
    class="gl-w-full gl-max-w-80 gl-rounded-2xl gl-border-1 gl-border-default gl-bg-default gl-p-6 gl-text-left gl-shadow-lg"
  >
    <h1 class="gl-text-size-h2 gl-leading-28 gl-font-bold gl-text-strong">Gather your {{ year }}</h1>

    <p v-if="!application" class="gl-mt-5 gl-text-base gl-leading-20 gl-text-subtle">
      No sign-in here, so no gather either. A report is served at <code>/&lt;username&gt;/&lt;year&gt;</code>.
    </p>

    <div v-else-if="asking" class="gl-mt-6 gl-text-base gl-leading-20 gl-text-subtle">One moment…</div>

    <template v-else>
      <SignedInAs v-if="viewer" :viewer="viewer" class="gl-mt-6" />

      <div v-else class="gl-mt-6">
        <button
          type="button"
          class="gl-rounded-lg bg-(--gl-button-confirm-primary-background-color-default) gl-px-5 gl-py-3 gl-text-base gl-leading-20 gl-font-bold text-(--gl-button-confirm-primary-foreground-color-default) hover:bg-(--gl-button-confirm-primary-background-color-hover)"
          @click="signIn"
        >
          Sign in with GitLab
        </button>
      </div>

      <button
        v-if="viewer && heldHere"
        type="button"
        class="gl-mt-5 gl-rounded-lg bg-(--gl-button-confirm-primary-background-color-default) gl-px-5 gl-py-3 gl-text-base gl-leading-20 gl-font-bold text-(--gl-button-confirm-primary-foreground-color-default) hover:bg-(--gl-button-confirm-primary-background-color-hover) disabled:gl-cursor-not-allowed disabled:gl-opacity-6"
        :disabled="gathering"
        @click="start"
      >
        {{ gathering ? 'Gathering…' : `Gather my ${year}` }}
      </button>
      <button
        v-else-if="viewer"
        type="button"
        class="gl-mt-5 gl-rounded-lg bg-(--gl-button-confirm-primary-background-color-default) gl-px-5 gl-py-3 gl-text-base gl-leading-20 gl-font-bold text-(--gl-button-confirm-primary-foreground-color-default) hover:bg-(--gl-button-confirm-primary-background-color-hover)"
        @click="askToGather"
      >
        Let this tab gather
      </button>
    </template>

    <section v-if="run" class="gl-mt-6 gl-border-t-1 gl-border-default gl-pt-5">
      <h2 class="gl-text-base gl-leading-20 gl-font-bold gl-text-strong">@{{ run.username }} · {{ run.year }}</h2>

      <dl class="gl-mt-3 gl-flex gl-flex-wrap gl-gap-x-6 gl-text-base gl-leading-20 gl-text-subtle">
        <div class="gl-flex gl-gap-3">
          <dt>Record sets</dt>
          <dd class="gl-font-bold gl-text-strong">{{ run.arrivals.length }} of {{ EVERY_SET }}</dd>
        </div>
        <div v-if="firstFigure !== undefined" class="gl-flex gl-gap-3">
          <dt>First figure after</dt>
          <dd class="gl-font-bold gl-text-strong">{{ seconds(firstFigure) }}</dd>
        </div>
        <div v-if="gathering" class="gl-flex gl-gap-3">
          <dt>Running</dt>
          <dd class="gl-font-bold gl-text-strong">{{ seconds(runningMs) }}</dd>
        </div>
        <div v-else-if="run.endedMs !== undefined" class="gl-flex gl-gap-3">
          <dt>{{ run.failure ? 'Stopped after' : 'Whole run' }}</dt>
          <dd class="gl-font-bold gl-text-strong">{{ seconds(run.endedMs) }}</dd>
        </div>
      </dl>

      <ol class="gl-mt-5 gl-space-y-4">
        <li v-for="arrival of run.arrivals" :key="arrival.name">
          <h3 class="gl-text-base gl-leading-20 gl-font-semibold gl-text-strong">{{ titleOf(arrival.name) }}</h3>
          <ul class="gl-mt-2 gl-flex gl-flex-wrap gl-gap-x-5 gl-text-base gl-leading-20 gl-text-subtle">
            <li v-for="tally of figuresIn(arrival.records)" :key="tally.label">
              <span class="gl-font-bold gl-text-strong">{{ tally.count }}</span>
              {{ tally.label }}
            </li>
          </ul>
        </li>
        <li v-for="name of gathering ? stillToCome(run) : []" :key="name">
          <h3 class="gl-text-base gl-leading-20 gl-font-semibold gl-text-disabled">{{ titleOf(name) }}</h3>
        </li>
      </ol>

      <div v-if="whole" class="gl-mt-5">
        <a
          v-if="served"
          :href="served"
          class="gl-inline-block gl-rounded-lg bg-(--gl-button-confirm-primary-background-color-default) gl-px-5 gl-py-3 gl-text-base gl-leading-20 gl-font-bold text-(--gl-button-confirm-primary-foreground-color-default) hover:bg-(--gl-button-confirm-primary-background-color-hover)"
        >
          Open my {{ run.year }}
        </a>
        <button
          v-else
          type="button"
          class="gl-rounded-lg bg-(--gl-button-confirm-primary-background-color-default) gl-px-5 gl-py-3 gl-text-base gl-leading-20 gl-font-bold text-(--gl-button-confirm-primary-foreground-color-default) hover:bg-(--gl-button-confirm-primary-background-color-hover) disabled:gl-cursor-not-allowed disabled:gl-opacity-6"
          :disabled="sending"
          @click="publish"
        >
          {{ sending ? 'Publishing…' : 'Publish my report' }}
        </button>
        <p v-if="refusal" class="gl-mt-4 gl-text-base gl-leading-20 gl-text-subtle">{{ refusal }}</p>
      </div>
    </section>
  </div>
</template>
