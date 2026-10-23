<script setup lang="ts">
// PROTOTYPE, throwaway: GatherCard.vue's behaviour on the cover's ground. Same states, same copy,
// same Rebased components; the arrivals it reads are drawn as sets of points of light.
import { computed, onUnmounted, ref, watch } from 'vue';
import { PUBLISHED_FILES } from '~/cli/published_files';
import RebasedAvatar from '~/web/components/rebased/RebasedAvatar.vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import { type Application, failureIn } from '../authorising/authorisation';
import { authorisationIn, browser } from '../authorising/browser';
import { useViewer } from '../authorising/useViewer';
import GatherSets from '../index/GatherSets.prototype.vue';
import StorySurface from '../index/StorySurface.prototype.vue';
import { type Gathering, REST } from '../index/storyLights.prototype';
import { EVERY_SET, figuresIn, firstFigureMs, gatherInBrowser, readingAs, seconds } from './gathering';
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

const drawn = computed<Gathering>(() => {
  if (run.value === undefined) return REST;
  if (gathering.value) return { kind: 'sets', done: run.value.arrivals.length, of: EVERY_SET, held: false };
  if (whole.value) return { kind: 'whole', of: EVERY_SET };
  return run.value.failure ? { kind: 'stopped' } : REST;
});

const NAMES = PUBLISHED_FILES;

const counts = computed(() =>
  NAMES.map((name) => {
    const arrival = run.value?.arrivals.find((each) => each.name === name);
    return arrival && figuresIn(arrival.records).reduce((sum, { count }) => sum + count, 0);
  }),
);

const current = computed(() => (gathering.value ? counts.value.findIndex((count) => count === undefined) : undefined));

const LARGE = 'min-h-[44px]! px-[22px]! text-[15px]! font-[600]!';
const LEDE = 'gl-mt-6 max-w-[36ch] leading-[1.4] text-[clamp(18px,1.8vw,24px)]';
</script>

<template>
  <StorySurface :year="year" :gathering="drawn">
    <h2 v-if="drawn.kind === 'rest' || drawn.kind === 'stopped'" :class="LEDE">Gather your {{ year }}</h2>

    <p v-if="!application" :class="LEDE">
      No sign-in here, so no gather either. A report is served at <code>/&lt;username&gt;/&lt;year&gt;</code>.
    </p>

    <p v-else-if="asking" :class="LEDE">One moment…</p>

    <template v-else>
      <div v-if="!viewer" class="gl-mt-7">
        <RebasedButton variant="confirm" :class="LARGE" @click="signIn">Sign in with GitLab</RebasedButton>
      </div>

      <div v-else-if="heldHere" class="gl-mt-7">
        <RebasedButton variant="confirm" :disabled="gathering" :class="LARGE" @click="start">
          {{ gathering ? 'Gathering…' : `Gather my ${year}` }}
        </RebasedButton>
      </div>
      <div v-else class="gl-mt-7">
        <RebasedButton variant="confirm" :class="LARGE" @click="askToGather">Let this tab gather</RebasedButton>
      </div>
    </template>

    <GatherSets v-if="run" :names="NAMES" :counts="counts" :current="current" :share="run.arrivals.length / EVERY_SET">
      <span>{{ run.arrivals.length }} of {{ EVERY_SET }} record sets</span>
      <span v-if="firstFigure !== undefined">first figure after {{ seconds(firstFigure) }}</span>
      <span v-if="gathering">{{ seconds(runningMs) }}</span>
      <span v-else-if="run.endedMs !== undefined">
        {{ run.failure ? 'stopped after' : 'whole run' }} {{ seconds(run.endedMs) }}
      </span>
      <template v-if="whole">
        <RebasedButton v-if="served" variant="confirm" :href="served" :class="LARGE"
          >Open my {{ run.year }}</RebasedButton
        >
        <RebasedButton v-else variant="confirm" :disabled="sending" :class="LARGE" @click="publish">
          {{ sending ? 'Publishing…' : 'Publish my report' }}
        </RebasedButton>
      </template>
    </GatherSets>
    <p v-if="refusal" :class="LEDE">{{ refusal }}</p>

    <div v-if="viewer && !run" class="gl-mt-6 gl-flex gl-items-center gl-gap-4">
      <RebasedAvatar :entity-name="viewer.username" :src="viewer.avatarUrl" :size="32" />
      <span class="gl-font-monospace text-[12px] text-(--mute)">signed in as @{{ viewer.username }}</span>
    </div>
  </StorySurface>
</template>
