<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import { type Application, failureIn } from '../authorising/authorisation';
import { authorisationIn, browser } from '../authorising/browser';
import SignedInAs from '../authorising/SignedInAs.vue';
import { useViewer } from '../authorising/useViewer';
import GatherSets from '../surface/GatherSets.vue';
import StorySurface from '../surface/StorySurface.vue';
import type { Treatment } from '../surface/treatment';
import {
  EVERY_SET,
  firstFigureMs,
  gatherInBrowser,
  gatheringIn,
  readingAs,
  seconds,
  setsIn,
  titleOf,
} from './gathering';
import { reportIn, sendReport } from './sending';
import { type Run, shelf } from './shelf';

interface Props {
  application?: Application;
  treatment?: Treatment;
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

const drawn = computed(() => gatheringIn(run.value, gathering.value));

const sets = computed(() => run.value && setsIn(run.value).map((set) => ({ ...set, name: titleOf(set.name) })));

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

const isNew = computed(() => props.treatment === 'new');

const LEDE = computed(() => (isNew.value ? 'rb-sb' : 'gl-mt-6 max-w-[36ch] leading-[1.4] text-[clamp(18px,1.8vw,24px)]'));

const ROW = computed(() => (isNew.value ? 'rb-actions' : 'gl-mt-7'));
</script>

<template>
  <StorySurface :gathering="drawn" :year="year" :treatment="treatment">
    <h2 v-if="drawn.kind === 'rest' || drawn.kind === 'stopped'" :class="LEDE">Gather your {{ year }}</h2>

    <p v-if="!application" :class="LEDE">
      No sign-in here, so no gather either. A report is served at <code>/&lt;username&gt;/&lt;year&gt;</code>.
    </p>

    <p v-else-if="asking" :class="[LEDE, isNew && 'rb-waiting']">One moment…</p>

    <template v-else>
      <div v-if="!viewer" :class="ROW">
        <RebasedButton variant="confirm" @click="signIn">Sign in with GitLab</RebasedButton>
      </div>
      <div v-else-if="heldHere" :class="ROW">
        <RebasedButton variant="confirm" :disabled="gathering" @click="start">
          {{ gathering ? 'Gathering…' : `Gather my ${year}` }}
        </RebasedButton>
      </div>
      <div v-else :class="ROW">
        <RebasedButton variant="confirm" @click="askToGather">Let this tab gather</RebasedButton>
      </div>
    </template>

    <GatherSets v-if="run" :share="run.arrivals.length / EVERY_SET" :sets="sets" :treatment="treatment">
      <span>{{ run.arrivals.length }} of {{ EVERY_SET }} record sets</span>
      <span v-if="firstFigure !== undefined">first figure after {{ seconds(firstFigure) }}</span>
      <span v-if="!gathering && run.endedMs !== undefined">
        {{ run.failure ? 'stopped after' : 'whole run' }} {{ seconds(run.endedMs) }}
      </span>
      <template #beside>
        <span v-if="gathering" class="gl-font-monospace gl-text-sm text-(--mute)">{{ seconds(runningMs) }}</span>
        <template v-if="whole">
          <RebasedButton v-if="served" variant="confirm" :href="served">Open my {{ run.year }}</RebasedButton>
          <RebasedButton v-else variant="confirm" :disabled="sending" @click="publish">
            {{ sending ? 'Publishing…' : 'Publish my report' }}
          </RebasedButton>
        </template>
      </template>
    </GatherSets>
    <p v-if="refusal" :class="[isNew ? 'rb-failure' : 'gl-mt-4 gl-text-base gl-leading-20', 'gl-text-subtle']">
      {{ refusal }}
    </p>

    <SignedInAs v-if="viewer" :viewer="viewer" :class="isNew ? 'rb-viewer' : 'gl-mt-6'" />
  </StorySurface>
</template>
