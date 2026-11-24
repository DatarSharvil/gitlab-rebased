<script setup lang="ts">
import { computed, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '~/web/components/composables/useReducedMotion';
import EnterBar from '~/web/components/EnterBar.vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import RebasedFormSelect from '~/web/components/rebased/RebasedFormSelect.vue';
import { FROM_LOADER } from '~/web/index/deepLink';
import { LOADER_BAR_WIDTH } from '~/web/index/game/gateLoader';
import { failureIn } from '../authorising/authorisation';
import type { RunState } from '../running/queue';
import { type YearHeld, yearsToGather } from '../serving/yourYears';
import { type ReplayStep, replayOf } from '../surface/replay';
import { type Gathering, gatheringOf, showsARun } from '../surface/runShown';

interface Props {
  joinedAt: string;
  years: readonly YearHeld[];
}

const props = defineProps<Props>();

const emit = defineEmits<{ stored: []; gathering: [year: number, gathering: Gathering] }>();

const leaving = defineModel<boolean>('leaving', { default: false });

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

const gathering = computed(() => gatheringOf(run.value));

const failure = ref<string>();

watch(gathering, (now) => emit('gathering', asked.value, now));

const ASK_EVERY_MS = 1000;

/** A deploy restarts the service under a run, so a poll goes unanswered for as long as one takes. */
const UNANSWERED_FOR_AT_MOST = 120;

let pending: ReturnType<typeof setTimeout> | undefined;

let unanswered = 0;

onUnmounted(() => clearTimeout(pending));

const show = (now: RunState): void => {
  run.value = now;
  if (now.state === 'stored') emit('stored');
};

const replay = (steps: readonly ReplayStep[]): void => {
  const [step, ...rest] = steps;

  if (step === undefined) return;
  pending = setTimeout(() => {
    show(step.run);
    replay(rest);
  }, step.after);
};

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
    clearTimeout(pending);
    const answered = read as RunState;

    if (answered.state === 'stored' && !showsARun(gathering.value)) {
      replay(replayOf(answered));
      return;
    }
    show(answered);
    if (answered.state === 'queued' || answered.state === 'running' || answered.state === 'waiting') {
      pending = setTimeout(() => void askTheQueue(year), ASK_EVERY_MS);
    }
  } catch (cause) {
    unanswered += 1;
    if (init === undefined && unavailable && unanswered < UNANSWERED_FOR_AT_MOST) {
      pending = setTimeout(() => void askTheQueue(year), ASK_EVERY_MS);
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

const reduced = useReducedMotion();

const OUT_BEATS_MS = 260;

const start = (): void => {
  if (run.value?.state !== 'stored') return;
  const at = run.value.at + FROM_LOADER;

  if (reduced.value) {
    location.assign(at);
    return;
  }
  leaving.value = true;
  // A page restored from the back-forward cache keeps the state it was left in.
  addEventListener(
    'pageshow',
    () => {
      leaving.value = false;
    },
    { once: true },
  );
  setTimeout(() => location.assign(at), OUT_BEATS_MS);
};

const startClicked = (event: MouseEvent): void => {
  if (event.defaultPrevented || event.button !== 0 || reduced.value) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  start();
};

const startBar = useTemplateRef<InstanceType<typeof EnterBar>>('startBar');

watch(startBar, (bar) => bar?.$el.focus({ preventScroll: true }), { flush: 'post' });

defineExpose({ start });

const invitation = computed(() => {
  if (run.value?.state === 'stopped' && chosen.value === asked.value) return `Your ${asked.value} stopped. Ask again`;
  const held = props.years.some(({ year }) => year === String(chosen.value));

  return held ? `Gather my ${chosen.value} again` : `Gather my ${chosen.value}`;
});
</script>

<template>
  <div :class="showsARun(gathering) && 'gl-flex gl-flex-col gl-gap-3'">
    <template v-if="run?.state === 'stored'">
      <EnterBar ref="startBar" :href="run.at + FROM_LOADER" :class="['start', { leaving }]" @click="startClicked"
        >Start</EnterBar
      >
      <RebasedButton v-if="!leaving" class="glink" category="tertiary" @click="run = undefined">Back</RebasedButton>
    </template>
    <div v-if="!run || run.state === 'stopped'" class="gl-mt-7 gl-flex gl-flex-wrap gl-items-center gl-gap-3">
      <RebasedFormSelect v-model="chosenYear" label="Year to gather" :options="yearChoices" />
      <RebasedButton variant="confirm" @click="askForARun(chosen)">{{ invitation }}</RebasedButton>
    </div>
    <p v-if="failure" class="gl-mt-4 gl-text-sm gl-leading-16 gl-text-danger">{{ failure }}</p>
  </div>
</template>

<style scoped>
div > .start {
  align-self: center;
  width: v-bind(LOADER_BAR_WIDTH);
  max-width: 100%;
  padding: 0 48px 0 0;
}
.glink {
  align-self: center;
  width: auto;
  min-height: 0;
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  color: var(--fg2);
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.04em;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.glink:hover {
  background: none;
  color: var(--fg);
}
.glink:focus-visible {
  outline: 2px solid var(--fg);
  outline-offset: 3px;
  box-shadow: none;
}
@keyframes ready {
  from {
    clip-path: inset(0 0 100% 0);
  }
  33.33% {
    clip-path: inset(0 0 calc(100% - 1px) 0);
  }
  66.67% {
    clip-path: none;
    background: #0f0e13;
    box-shadow: 0 0 0 1px var(--fg);
  }
}
@keyframes arrive {
  from {
    visibility: hidden;
  }
}
@keyframes leave {
  from {
    background: #0f0e13;
    box-shadow: 0 0 0 1px var(--fg3);
  }
  33.33% {
    background: none;
    box-shadow: 0 0 0 1px var(--fg);
  }
  66.67% {
    clip-path: inset(0 0 calc(100% - 1px) 0);
    background: var(--fg);
  }
  to {
    visibility: hidden;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .start {
    animation: ready 0.21s steps(1, end) both;
  }
  .start > :deep(span) {
    animation: arrive 0.01s steps(1, end) 0.28s both;
  }
  .leaving {
    animation: leave 0.21s steps(1, end) 0.04s forwards;
  }
  .leaving > :deep(span) {
    visibility: hidden;
  }
}
@media (pointer: coarse) {
  .glink {
    min-height: 44px;
  }
}
</style>
