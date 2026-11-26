<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import GateCanvas from '~/web/index/GateCanvas.vue';
import GameLockup from '~/web/index/game/GameLockup.vue';
import { LOADER_BAR_WIDTH } from '~/web/index/game/gateLoader';
import { progressPitch } from '~/web/index/game/runnerSound';
import { pageSound } from '~/web/index/pageSound';
import { STORY_INKS } from '~/web/index/palette';
import GatherLoader from './GatherLoader.vue';
import { GATE_SOUNDS, loadingShare } from './gateSound';
import { type Gathering, gameOf, headlineOf, hudOf, loaderOf, REST, showsARun } from './runShown';

const {
  gathering = REST,
  year = new Date().getUTCFullYear(),
  handle = undefined,
  greeting = undefined,
  leaving = false,
  readout = undefined,
} = defineProps<{
  gathering?: Gathering;
  year?: number;
  handle?: string;
  greeting?: string;
  leaving?: boolean;
  readout?: string;
}>();

const emit = defineEmits<{ 'start-run': [] }>();

const thisYear = new Date().getUTCFullYear();

const sentence = computed(() => headlineOf(gathering, year, greeting ?? `Rebased ${thisYear}`));

const hud = computed(() => readout ?? hudOf(gathering));

const run = computed(() => (showsARun(gathering) ? gathering : undefined));

const greets = computed(() => greeting !== undefined && !run.value);

const lines = computed(() => (run.value ? loaderOf(run.value).lines : []));

const sound = pageSound();

const hex = (index: number) => `0x${String(index).padStart(4, '0')}`;

const title = useTemplateRef<HTMLElement>('title');

const focusLost = () => document.activeElement === null || document.activeElement === document.body;

const settleFocus = () => {
  if (focusLost()) title.value?.focus({ preventScroll: true });
};

const game = shallowRef<typeof import('~/web/sideQuest/bugRun/BugRun.vue').default>();
const playing = ref(false);

const startPlaying = async () => {
  game.value ??= await import('~/web/sideQuest/bugRun/BugRun.vue').then(
    (loaded) => loaded.default,
    () => undefined,
  );
  playing.value = game.value !== undefined && run.value !== undefined;
};

const play = (event: KeyboardEvent) => {
  if (playing.value || !run.value || !event.key.startsWith('Arrow')) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  void startPlaying();
};

/** The gate's track carries on under a run, with the loading layer over it. Bug run has the room to itself. */
watch(
  [() => gathering, playing, () => leaving],
  ([now, inGame, going]) => {
    const quiet = inGame || going;
    sound.yield(inGame);
    sound.stand(quiet ? undefined : GATE_SOUNDS.ambient);
    sound.over(quiet || !showsARun(now) ? undefined : GATE_SOUNDS.loading, loadingShare(now));
  },
  { immediate: true },
);

watch(
  () => gathering,
  (now, was) => {
    if (now.kind === 'whole' && was.kind !== 'whole') sound.play(GATE_SOUNDS.ready);
    else if (now.kind === 'stopped' && was.kind !== 'stopped') sound.play(GATE_SOUNDS.stopped);
    else if (now.kind !== 'sets' || playing.value) return;
    else if (now.until !== undefined && (was.kind !== 'sets' || was.until === undefined)) sound.play(GATE_SOUNDS.held);
    else if (was.kind === 'sets' && now.done > was.done) sound.play(GATE_SOUNDS.set, progressPitch(now.done, now.of));
  },
);

watch(
  () => leaving,
  (going) => {
    if (going) sound.play(GATE_SOUNDS.leaving);
  },
);

const startRun = () => {
  playing.value = false;
  emit('start-run');
};

onMounted(() => {
  sound.listen();
  if (run.value) settleFocus();
  addEventListener('keydown', play);
});

onUnmounted(() => {
  sound.leave();
  removeEventListener('keydown', play);
});

watch(
  () => run.value !== undefined,
  async () => {
    playing.value = false;
    await nextTick();
    settleFocus();
  },
);
</script>

<template>
  <div
    :class="['surface gl-dark-scope gl-antialiased scheme-dark', { loading: run, greets, leaving }]"
    :style="{ ...STORY_INKS, '--loader-bar': LOADER_BAR_WIDTH }"
  >
    <component
      :is="game"
      v-if="run && playing"
      class="game"
      context="gather"
      v-bind="gameOf(run, year)"
      @start-run="startRun"
      @leave="playing = false"
    >
      <RebasedButton class="switch" category="tertiary" @click="playing = false">Back to loading</RebasedButton>
    </component>
    <GatherLoader v-else-if="run" :gathering="run" :year="year" :handle="handle" :leaving="leaving" />
    <GateCanvas v-else />
    <div v-show="!playing" class="hud">
      <p class="lockup">
        <GameLockup /><span class="gl-sr-only">GitLab</span>
        <span v-if="greets" class="gname" aria-hidden="true">Rebased {{ thisYear }}</span>
      </p>
      <RebasedButton v-if="run" class="switch" category="tertiary" @click="startPlaying"
        ><span class="cue" aria-hidden="true">▶</span>Play Bug run</RebasedButton
      >
      <p v-if="hud" class="readout" aria-hidden="true" data-hud>{{ hud }}</p>
      <RebasedButton
        :class="['sound', { under: hud }]"
        category="tertiary"
        :aria-pressed="sound.on.value"
        aria-keyshortcuts="M"
        @click="sound.toggle"
        >Sound <span class="state" aria-hidden="true">{{ sound.on.value ? 'on' : 'off' }}</span>
        <kbd aria-hidden="true">M</kbd></RebasedButton
      >
    </div>
    <div v-show="!playing" class="column">
      <div class="panel">
        <div class="hello">
          <h1 ref="title" tabindex="-1" :class="[greets ? 'greeting' : 'view-title', { 'gl-sr-only': run }]">
            {{ sentence }}
          </h1>
          <ol v-if="lines.length > 0" class="glog" aria-hidden="true">
            <li v-for="(line, index) in lines" :key="line.label" :class="line.done ? 'ok' : 'run'">
              <b>{{ hex(index) }}</b><span>{{ line.label }}</span><em>{{ line.value }}</em
              ><i
                ><template v-if="line.done">OK</template
                ><s v-else class="gspin"><span></span><span></span><span></span><span></span></s></i
              >
            </li>
          </ol>
          <slot />
        </div>
        <slot name="bar" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.surface {
  --fg: #f7f7f5;
  --fg2: rgba(247, 247, 245, 0.62);
  --fg3: rgba(247, 247, 245, 0.22);
  --acc: #fb8017;
  --gate-focus: var(--acc);
  --st: env(safe-area-inset-top, 0px);
  --sl: env(safe-area-inset-left, 0px);
  --sr: env(safe-area-inset-right, 0px);
  --sb: env(safe-area-inset-bottom, 0px);
  --f-sans: "GitLab Sans", "Inter", ui-sans-serif, system-ui, sans-serif;
  --f-mono: "GitLab Mono", "JetBrains Mono", ui-monospace, monospace;
  position: relative;
  min-height: 100svh;
  background: #0f0e13;
  color: var(--fg);
}
.surface > .game {
  position: absolute;
  inset: 0;
}
.hud {
  position: absolute;
  inset: 0 0 auto;
  z-index: 1;
  pointer-events: none;
}
.lockup {
  position: absolute;
  left: max(24px, var(--sl));
  top: calc(24px + var(--st));
  display: flex;
  align-items: center;
  height: 20px;
  margin: 0;
  color: var(--fg);
}
.gname {
  display: flex;
  align-items: center;
  height: 100%;
  margin-left: 14px;
  padding-left: 14px;
  border-left: 1px solid var(--fg3);
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  white-space: nowrap;
}
.switch {
  min-height: 0;
  padding: 4px 8px;
  border: 1px solid var(--fg3);
  border-radius: 0;
  background: rgba(15, 14, 19, 0.8);
  color: var(--fg2);
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  pointer-events: auto;
}
.switch:hover {
  border-color: var(--fg2);
  background: rgba(15, 14, 19, 0.8);
  color: var(--fg);
}
.switch:focus-visible {
  outline: 2px solid var(--acc);
  outline-offset: 2px;
  box-shadow: none;
}
.hud .switch {
  position: absolute;
  left: 50%;
  top: calc(24px + var(--st));
  border-color: var(--fg2);
  color: var(--fg);
  transform: translateX(-50%);
}
.hud .switch:hover {
  border-color: var(--fg);
}
.sound {
  position: absolute;
  right: max(18px, calc(var(--sr) - 6px));
  top: calc(20px + var(--st));
  min-height: 0;
  padding: 4px 6px;
  border: 0;
  border-radius: 0;
  background: rgba(15, 14, 19, 0.8);
  color: var(--fg2);
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  pointer-events: auto;
}
.sound.under {
  top: calc(52px + var(--st));
}
.sound:hover {
  background: rgba(15, 14, 19, 0.8);
  color: var(--fg);
}
.sound:focus-visible {
  outline: 2px solid var(--acc);
  outline-offset: 2px;
  box-shadow: none;
}
.sound .state {
  display: inline-block;
  min-width: 3ch;
  color: var(--fg);
}
.sound kbd {
  margin-left: 4px;
  padding: 2px 4px 1px;
  font-size: 10px;
}
.cue {
  margin-right: 8px;
  color: var(--acc);
}
.readout {
  position: absolute;
  right: max(18px, calc(var(--sr) - 6px));
  top: calc(24px + var(--st));
  margin: 0;
  padding: 4px 6px;
  background: rgba(15, 14, 19, 0.8);
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  white-space: nowrap;
  color: var(--fg);
}
.column {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100svh;
  padding: calc(72px + var(--st)) 16px 48px;
}
.panel {
  width: min(100%, 560px);
  color: var(--ink);
}
.hello {
  padding: 30px 24px 24px;
  background: #050408;
}
.greets .hello {
  text-align: center;
}
.greeting {
  margin: 0 0 10px;
  font: 500 30px / 1.2 var(--f-sans);
  letter-spacing: -0.02em;
}
h1:focus {
  outline: none;
}
.loading .column {
  position: absolute;
  left: 50%;
  top: calc(49.5% + 28px);
  display: block;
  width: max(320px, var(--loader-bar));
  min-height: 0;
  padding: 0 0 24px;
  transform: translateX(-50%);
}
.loading .panel {
  width: 100%;
  color: var(--fg);
}
.loading .hello {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 0;
  background: none;
}
:where(.loading .panel) :deep(:where(a, button)) {
  width: 100%;
  min-height: 44px;
  border-color: var(--fg3);
  border-radius: 0;
  background: rgba(24, 23, 29, 0.9);
  color: var(--fg);
}
.loading .panel :deep(p) {
  margin: 0;
  padding: 8px 12px;
  background: rgba(24, 23, 29, 0.9);
}
.glog {
  margin: 0;
  padding: 0;
  list-style: none;
  font: 500 12px / 1.9 var(--f-mono);
}
.glog li {
  display: grid;
  grid-template-columns: auto 1fr auto auto;
  gap: 12px;
  color: var(--fg);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.glog li b {
  font-weight: 500;
  color: var(--fg3);
}
.glog li em {
  font-style: normal;
  text-align: right;
}
.glog li > i {
  font-style: normal;
  color: var(--acc);
  min-width: 2ch;
}
.glog li.ok {
  color: var(--fg2);
}
.glog li.ok em {
  color: var(--fg);
}
.glog li.ok > i {
  color: var(--mint, #84d4b6);
}
.gspin {
  display: inline-grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  width: 9px;
  height: 9px;
  vertical-align: -1px;
  text-decoration: none;
  color: var(--acc);
}
.gspin span {
  background: currentColor;
  animation: gspinf 0.8s steps(1) infinite;
}
.gspin span:nth-child(2) {
  animation-delay: -0.6s;
}
.gspin span:nth-child(4) {
  animation-delay: -0.4s;
}
.gspin span:nth-child(3) {
  animation-delay: -0.2s;
}
@keyframes arrive {
  from {
    visibility: hidden;
  }
}
@keyframes gspinf {
  0% {
    opacity: 1;
  }
  25% {
    opacity: 0;
  }
  100% {
    opacity: 0;
  }
}
@media (max-width: 759px) {
  .loading .column {
    width: min(88vw, 360px);
  }
  .glog {
    font-size: 11px;
  }
  .glog li {
    gap: 9px;
  }
  .greets .column {
    align-items: flex-end;
    padding-inline: 20px;
    padding-bottom: calc(52px + var(--sb));
  }
  .greets .panel {
    width: 100%;
  }
  .greets .hello {
    padding: 26px 18px 20px;
  }
  .greeting {
    font-size: 26px;
  }
  .gname {
    display: none;
  }
  .hud .switch {
    top: calc(60px + var(--st));
  }
}
@media (max-height: 520px) and (orientation: landscape) {
  .lockup {
    left: max(18px, var(--sl));
    top: calc(14px + var(--st));
    height: 15px;
  }
  .readout {
    right: max(12px, calc(var(--sr) - 6px));
    top: calc(11px + var(--st));
    font-size: 11px;
  }
  .hud .switch {
    top: calc(11px + var(--st));
  }
  .column {
    padding-top: calc(44px + var(--st));
  }
  .loading .column {
    padding-top: 0;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .glog {
    animation: arrive 0.01s steps(1, end) 0.95s both;
  }
  .leaving .glog {
    visibility: hidden;
  }
}
@media (prefers-reduced-motion: reduce) {
  .gspin span {
    animation: none;
  }
}
</style>
