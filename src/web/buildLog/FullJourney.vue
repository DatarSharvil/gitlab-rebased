<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
import SignInCard from '~/service/index/SignInCard.vue';
import type { RunState } from '~/service/running/queue';
import type { YearHeld } from '~/service/serving/yourYears';
import { A_VIEWER, AN_APPLICATION, IN_AN_HOUR } from '~/service/testing/stories';
import DashboardSample from '../dashboard/DashboardSample.vue';
import { FIXTURES } from '../index/frames/figureFixtures';
import { storyFrames } from '../index/storyFrames';
import type { Step } from './journey';
import NewScrollStory from './NewScrollStory.vue';

const { start = 'sign-in' } = defineProps<{ start?: Step }>();

const STEPS: readonly { step: Step; label: string }[] = [
  { step: 'sign-in', label: 'Sign in' },
  { step: 'gather', label: 'Gather' },
  { step: 'story', label: 'Story' },
  { step: 'dashboard', label: 'Dashboard' },
];

const OF = 9;
const YEAR = '2026';
const STORED_AT = `/${A_VIEWER.username}/${YEAR}`;

const A_WHOLE_RUN: readonly RunState[] = [
  ...[3, 3, 2, 2, 1, 1].map((position): RunState => ({ state: 'queued', position })),
  ...[0, 1, 1, 2, 3, 3, 4].map((sets): RunState => ({ state: 'running', sets, of: OF })),
  ...Array.from({ length: 5 }, (): RunState => ({ state: 'waiting', until: IN_AN_HOUR, sets: 4, of: OF })),
  ...[5, 6, 6, 7, 8, 8, 9].map((sets): RunState => ({ state: 'running', sets, of: OF })),
  { state: 'stored', at: STORED_AT },
];

const frames = storyFrames(FIXTURES.guardian.figures, {
  reader: { username: A_VIEWER.username, joinedAt: A_VIEWER.joinedAt },
  gitlabYear: YEAR,
});

const step = ref<Step>(start);
const mounted = ref(0);
const shown = computed(() => (step.value === 'gather' ? 'sign-in' : step.value));

const server = reactive({ signedIn: start !== 'sign-in', years: [] as YearHeld[], polled: 0 });

const current = computed((): Step => {
  if (step.value === 'story' || step.value === 'dashboard') return step.value;
  return server.signedIn ? 'gather' : 'sign-in';
});

const lead = (step: Step) => {
  server.signedIn = step !== 'sign-in';
  if (step === 'sign-in' || step === 'gather') {
    server.polled = 0;
    server.years = [];
  }
};

const jump = (to: Step) => {
  lead(to);
  step.value = to;
  mounted.value += 1;
  window.scrollTo({ top: 0 });
  document.scrollingElement?.scrollTo({ top: 0 });
};

const later = <T,>(ms: number, value: T) => new Promise<T>((done) => setTimeout(() => done(value), ms));

const answer = (status: number, json?: unknown) =>
  json === undefined ? new Response(null, { status }) : Response.json(json, { status });

const theNetwork = window.fetch;

window.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  const method = (init?.method ?? 'GET').toUpperCase();

  if (url.pathname === '/session') {
    if (method !== 'GET') {
      server.signedIn = false;
      return answer(204);
    }
    return later(500, server.signedIn ? answer(200, { viewer: A_VIEWER, expiresIn: 3600 }) : answer(204));
  }
  if (url.pathname === '/years') {
    if (method === 'DELETE') {
      const { year } = JSON.parse(String(init?.body ?? '{}')) as { year: number };
      server.years = server.years.filter((held) => held.year !== String(year));
      return later(400, answer(204));
    }
    return later(300, answer(200, { years: server.years }));
  }
  if (url.pathname === '/runs') {
    if (method === 'POST') server.polled = 0;
    const run = A_WHOLE_RUN[Math.min(server.polled, A_WHOLE_RUN.length - 1)];
    server.polled += 1;
    if (run?.state === 'stored') server.years = [{ year: YEAR, at: STORED_AT }];
    return answer(200, run);
  }
  return theNetwork.call(window, input, init);
};

const intercept = (event: MouseEvent) => {
  const target = event.target as HTMLElement | null;
  const link = target?.closest('a');
  if (link?.getAttribute('href')?.startsWith(`/${A_VIEWER.username}/`)) {
    event.preventDefault();
    jump('story');
    return;
  }
  const button = target?.closest('button');
  if (button?.textContent?.trim() === 'Sign in with GitLab') {
    event.preventDefault();
    event.stopImmediatePropagation();
    jump('gather');
  }
};

onMounted(() => {
  document.addEventListener('click', intercept, true);
});

onUnmounted(() => {
  window.fetch = theNetwork;
  document.removeEventListener('click', intercept, true);
});
</script>

<template>
  <div>
    <SignInCard
      v-if="shown === 'sign-in'"
      :key="`card-${mounted}`"
      :application="AN_APPLICATION"
      treatment="new"
    />
    <NewScrollStory v-else-if="shown === 'story'" :key="`story-${mounted}`" :frames="frames" @dashboard="jump('dashboard')" />
    <DashboardSample v-else :key="`dashboard-${mounted}`" treatment="new" />

    <nav class="rb-journey" aria-label="Prototype journey">
      <span class="rb-journey-tag">Prototype</span>
      <button
        v-for="({ step: each, label }, index) of STEPS"
        :key="each"
        type="button"
        :aria-current="current === each ? 'step' : undefined"
        @click="jump(each)"
      >
        {{ index + 1 }} {{ label }}
      </button>
    </nav>
  </div>
</template>

<style>
.rb-journey {
  position: fixed;
  left: 50%;
  bottom: 16px;
  z-index: 1000;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 999px;
  background: #fff;
  color: #18171d;
  box-shadow: 0 4px 24px rgb(0 0 0 / 0.5);
  font: 500 13px/1 var(--gl-font-family-regular);
  white-space: nowrap;
}
.rb-journey-tag { padding: 0 8px 0 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; font-size: 11px; }
.rb-journey button { padding: 8px 12px; border: 0; border-radius: 999px; background: transparent; color: inherit; cursor: pointer; }
.rb-journey button:hover { background: #eee; }
.rb-journey button[aria-current] { background: #fc6d26; color: #fff; }
@media (max-width: 760px) {
  .rb-journey-tag { display: none; }
  .rb-journey button { padding: 8px 9px; }
}
</style>
