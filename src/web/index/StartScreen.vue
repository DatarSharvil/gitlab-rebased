<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { measure } from '../components/measure';
import RebasedButton from '../components/rebased/RebasedButton.vue';
import RebasedDisclosureDropdown from '../components/rebased/RebasedDisclosureDropdown.vue';
import { type YearAt, yearMenuOf } from '../components/yearMenu';
import BugRun from '../sideQuest/bugRun/BugRun.vue';
import type { Board } from '../sideQuest/bugRun/board';
import GateCanvas from './GateCanvas.vue';
import GameLockup from './game/GameLockup.vue';
import { GATE } from './gateSound';
import './startMenu.css';
import './game/gameTokens.css';
import { padded } from './game/levelText';
import { type Invitation, pillOf } from './invitation';
import PlayYourOwn from './PlayYourOwn.vue';
import { pageSound } from './pageSound';
import { JOURNEY_NAMES, type Journey } from './runPlan';
import { cursorAfter, focusAfter, type MenuChoice, menuOf } from './startMenu';
import type { StoryLevel } from './storyLevels';

const {
  levels,
  dashboardHref,
  year,
  username,
  finished,
  invitation = undefined,
  fromLevel = false,
  left = false,
  years = undefined,
  board = undefined,
  journey = undefined,
  journeys = [],
} = defineProps<{
  levels: readonly StoryLevel[];
  dashboardHref: string;
  year: string;
  username: string;
  finished: boolean;
  invitation?: Invitation;
  fromLevel?: boolean;
  left?: boolean;
  years?: readonly YearAt[];
  board?: Board;
  journey?: Journey;
  journeys?: readonly Journey[];
}>();

const emit = defineEmits<{ play: []; journey: [journey: Journey]; card: []; level: [index: number]; resume: [] }>();

const sample = computed(() => journey?.startsWith('sample-') ?? false);
const menu = computed(() =>
  menuOf({
    visitor: invitation !== undefined,
    finished,
    fromLevel,
    left,
    board: board !== undefined,
    journeys,
    sample: sample.value,
  }),
);
const routeNamed = computed(() =>
  journey && journey !== 'private' && journeys.length > 0 ? JOURNEY_NAMES[journey].toLowerCase() : undefined,
);
const routeTag = computed(() => (routeNamed.value ? ` · ${routeNamed.value}` : ''));
const routeSaid = computed(() => (routeNamed.value ? ` on the ${routeNamed.value}` : ''));
const bugRunMenu = computed(() => menu.value.find(({ choice }) => choice === 'bugRun')?.submenu);
const journeysItem = computed(() => menu.value.find(({ choice }) => choice === 'journeys'));
const journeysMenu = computed(() => journeysItem.value?.submenu);
const pill = computed(() => pillOf(invitation, 'start'));
const yearMenu = computed(() => years && yearMenuOf(years, year));
const hrefs = computed(
  (): Partial<Record<MenuChoice, string>> => ({
    dashboard: dashboardHref,
    leaderboard: board?.leaderboard,
  }),
);

const view = ref<'menu' | 'levels' | 'bugRunMenu' | 'journeysMenu' | 'bugRun'>('menu');

const sound = pageSound();
/** The gate's track plays under the menus. Bug run, opened from here, has its own track and its own sound control. */
watch(
  view,
  (shown) => {
    sound.stand(shown === 'bugRun' ? undefined : GATE.ambient);
    sound.yield(shown === 'bugRun');
  },
  { immediate: true },
);
const at = ref(0);
const nav = useTemplateRef<HTMLElement>('nav');

const items = () => [...(nav.value?.querySelectorAll<HTMLElement>('[data-item]') ?? [])];

const focusAt = (index: number, options?: FocusOptions) => {
  at.value = index;
  items()[index]?.focus(options);
};

const showing = async (shown: typeof view.value, focused: number) => {
  view.value = shown;
  await nextTick();
  focusAt(focused);
};

const FIRST_ROW = 1;
const backTo = (to: MenuChoice) =>
  showing(
    'menu',
    menu.value.findIndex(({ choice }) => choice === to),
  );
const leftBugRun = () => (bugRunMenu.value ? showing('bugRunMenu', FIRST_ROW) : backTo('bugRun'));
const playBugRun = () => {
  view.value = 'bugRun';
};

const play = () => {
  measure('story_start', { from: 'play' });
  emit('play');
};

const pick = (index: number) => {
  sound.play(GATE.enter);
  if (index === 0) return play();
  measure('story_start', { from: 'level' });
  emit('level', index);
};

const CHOSEN: Record<MenuChoice, () => unknown> = {
  resume: () => emit('resume'),
  play,
  journeys: () => showing('journeysMenu', FIRST_ROW),
  journey: () => undefined,
  levels: () => showing('levels', FIRST_ROW),
  card: () => {
    measure('story_start', { from: 'card' });
    emit('card');
  },
  bugRun: () => (bugRunMenu.value ? showing('bugRunMenu', FIRST_ROW) : playBugRun()),
  startBugRun: playBugRun,
  dashboard: () => measure('dashboard_open', { content_type: 'dashboard' }),
  leaderboard: () => undefined,
};

const OPENS: ReadonlySet<MenuChoice> = new Set(['levels', 'bugRun', 'journeys']);

const choose = (choice: MenuChoice) => {
  sound.play(OPENS.has(choice) && (choice !== 'bugRun' || bugRunMenu.value) ? GATE.opened : GATE.enter);
  void CHOSEN[choice]();
};

const takeJourney = (to: Journey) => {
  sound.play(GATE.enter);
  emit('journey', to);
  void backTo('journeys');
};

interface Row {
  key: string;
  label: string;
  number?: string;
  about?: string;
  href?: string;
  chosen: () => void;
}

const submenu = computed((): { title: string; from: MenuChoice; rows: Row[] } | undefined => {
  if (view.value === 'levels') {
    const rows = levels.map((level, index) => ({
      key: level.id,
      label: level.name,
      number: padded(level.hud.number),
      about: level.about,
      chosen: () => pick(index),
    }));
    return { title: 'Level select', from: 'levels', rows };
  }
  if (view.value === 'bugRunMenu') {
    const rows = (bugRunMenu.value ?? []).map(({ choice, label }) => ({
      key: choice,
      label,
      href: hrefs.value[choice],
      chosen: () => choose(choice),
    }));
    return { title: 'Bug run', from: 'bugRun', rows };
  }
  if (view.value === 'journeysMenu') {
    const rows = (journeysMenu.value ?? []).map(({ label, journey: to }) => ({
      key: label,
      label,
      chosen: () => to && takeJourney(to),
    }));
    return { title: journeysItem.value?.heading ?? 'Other journeys', from: 'journeys', rows };
  }
  return undefined;
});

const back = () => {
  if (!submenu.value && !fromLevel) return;
  sound.play(GATE.shut);
  if (submenu.value) void backTo(submenu.value.from);
  else if (fromLevel) emit('resume');
};

const escaped = (event: KeyboardEvent) => {
  if (view.value === 'bugRun') return;
  event.stopPropagation();
  back();
};

const moved = (event: KeyboardEvent) => {
  const to = cursorAfter(event.key, at.value, items().length);
  if (to === undefined) return;
  event.preventDefault();
  if (to !== at.value) sound.play(GATE.moved);
  focusAt(to);
};

// A browser fires mouseenter, never mousemove, at an element that appears under a pointer at rest.
const pointed = (index: number) => {
  if (at.value === index) return;
  sound.play(GATE.moved);
  focusAt(index, { preventScroll: true });
};

watch(menu, async (now, was) => {
  if (view.value !== 'menu') return;
  const focused = nav.value?.contains(document.activeElement) ?? false;
  at.value = focusAfter(was, now, at.value);
  if (!focused) return;
  await nextTick();
  focusAt(at.value, { preventScroll: true });
});

onMounted(() => {
  sound.listen();
  focusAt(0, { preventScroll: true });
});

onUnmounted(() => sound.leave());
</script>

<template>
  <section class="start-screen game-tokens" aria-labelledby="starth" @keydown.esc="escaped">
    <div class="field" aria-hidden="true"><GateCanvas /></div>
    <BugRun v-if="view === 'bugRun'" class="bug-run-over" @leave="leftBugRun" />
    <template v-else>
      <div :class="['lockup', { 'served gl-dark-scope': years }]">
        <GameLockup /><span class="gl-sr-only">GitLab</span>
        <span class="gname">
          <RebasedDisclosureDropdown
            v-if="yearMenu"
            :toggle-text="`Rebased ${year}`"
            :items="yearMenu"
            toggle-class="gname-toggle"
          />
          <span v-else aria-hidden="true">Rebased {{ year }}</span>
        </span>
      </div>

      <div class="stage">
        <p class="tags" aria-hidden="true">
          <span>RB{{ year.slice(-2) }} · {{ levels.length }} levels{{ routeTag }}</span><span>@{{ username }}</span>
        </p>
        <h1 id="starth" class="word"><i class="chip" aria-hidden="true"></i>Rebased</h1>
        <p class="gl-sr-only">@{{ username }}'s {{ year }}, {{ levels.length }} levels{{ routeSaid }}</p>

        <nav ref="nav" class="gmenu" :aria-label="submenu?.title ?? 'Main menu'" @keydown="moved">
          <template v-if="!submenu">
            <RebasedButton
              v-for="(item, index) in menu"
              :key="item.choice"
              data-item
              category="tertiary"
              :class="['gmenu-item', { on: index === at }]"
              :href="hrefs[item.choice]"
              :tabindex="index === at ? 0 : -1"
              @focus="at = index"
              @mousemove="pointed(index)"
              @click="choose(item.choice)"
              >{{
                item.label
              }}</RebasedButton
            >
          </template>
          <template v-else>
            <h2 class="gmenu-sub">{{ submenu.title }}</h2>
            <RebasedButton
              data-item
              category="tertiary"
              :class="['gmenu-item', 'back', { on: at === 0 }]"
              :tabindex="at === 0 ? 0 : -1"
              @focus="at = 0"
              @mousemove="pointed(0)"
              @click="back"
              >Back</RebasedButton
            >
            <ol class="gmenu-list">
              <li v-for="(row, index) in submenu.rows" :key="row.key">
                <RebasedButton
                  data-item
                  category="tertiary"
                  :class="['gmenu-item', { 'gmenu-row': row.number, told: row.about, on: index + 1 === at }]"
                  :href="row.href"
                  :tabindex="index + 1 === at ? 0 : -1"
                  @focus="at = index + 1"
                  @mousemove="pointed(index + 1)"
                  @click="row.chosen"
                >
                  <span v-if="row.number" class="n">{{ row.number }}</span>{{ row.label }}
                  <span v-if="row.about" :class="['about', { 'gl-sr-only': index + 1 !== at }]">{{ row.about }}</span>
                </RebasedButton>
              </li>
            </ol>
          </template>
        </nav>

        <PlayYourOwn v-if="pill && !submenu" class="pill" :pill="pill" />
      </div>

      <RebasedButton
        class="gsound"
        category="tertiary"
        :aria-pressed="sound.on.value"
        aria-keyshortcuts="M"
        @click="sound.toggle"
        >Sound <span class="state" aria-hidden="true">{{ sound.on.value ? 'on' : 'off' }}</span>
        <kbd aria-hidden="true">M</kbd></RebasedButton
      >
      <p class="keys" aria-hidden="true">
        <span><kbd>↑</kbd><kbd>↓</kbd> select</span><span><kbd>⏎</kbd> confirm</span>
        <span v-if="submenu || fromLevel"><kbd>esc</kbd> {{ submenu ? 'back' : 'continue' }}</span>
      </p>
    </template>
  </section>
</template>

<style scoped>
.start-screen {
  position: absolute;
  inset: 0;
  z-index: 13;
  overflow: auto;
  background: #0f0e13;
  color: var(--fg);
  font-family: var(--f-mono);
}
.field {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.lockup {
  position: absolute;
  left: max(24px, var(--sl));
  top: calc(24px + var(--st));
  z-index: 1;
  display: flex;
  align-items: center;
  height: 20px;
  margin: 0;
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
.served {
  z-index: 2;
}
.gname :deep(.gname-toggle) {
  position: relative;
  gap: 6px;
  min-width: 0;
  min-height: 0;
  height: auto;
  margin: -6px;
  padding: 6px;
  border: 1px solid var(--fg3);
  border-radius: 0;
  background: rgba(15, 14, 19, 0.8);
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
}
.gname :deep(.gname-toggle:hover),
.gname :deep(.gname-toggle[aria-expanded="true"]) {
  border-color: var(--fg2);
  background: rgba(15, 14, 19, 0.8);
  color: var(--fg);
}
.gname :deep(.gname-toggle::after) {
  content: "";
  position: absolute;
  inset: -10px -4px;
}
.gname :deep(.gname-toggle svg) {
  width: 12px;
  height: 12px;
}
.stage {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100%;
  padding: calc(72px + var(--st)) max(16px, var(--sr)) calc(64px + var(--sb)) max(16px, var(--sl));
}
.tags {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  width: min(100%, 460px);
  margin: 0 0 18px;
}
.tags span {
  min-width: 0;
  overflow: hidden;
  padding: 3px 6px;
  background: rgba(15, 14, 19, 0.8);
  color: var(--fg2);
  font: 500 10px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.word {
  display: flex;
  align-items: center;
  gap: 0.22em;
  margin: 0 0 36px;
  font: 600 clamp(56px, min(10vw, 16vh), 128px) / 1 var(--f-sans);
  letter-spacing: -0.05em;
  white-space: nowrap;
  text-shadow: 0 0 30px rgba(247, 247, 245, 0.22);
}
.chip {
  position: relative;
  flex: none;
  width: 0.44em;
  height: 0.44em;
  margin-right: 0.12em;
  transform: scaleX(-1);
}
.chip::before,
.chip::after {
  content: "";
  position: absolute;
  background: var(--fg);
}
.chip::before {
  right: 0;
  top: 0;
  width: 0.17em;
  height: 0.17em;
}
.chip::after {
  left: 0;
  bottom: 0;
  width: 0.26em;
  height: 0.26em;
}
.start-screen .bug-run-over {
  background: none;
}
.back {
  min-height: 38px;
  font-size: 13px;
}
.n {
  color: var(--fg3);
  font-variant-numeric: tabular-nums;
}
.gmenu-row.on .n {
  color: var(--fg2);
}
.told {
  display: grid;
  grid-template-columns: auto auto 1fr;
  align-content: center;
  gap: 0 14px;
  text-align: start;
}
.about {
  grid-column: 3;
  margin-top: 6px;
  color: var(--fg2);
  font: 400 11px / 1.2 var(--f-mono);
  letter-spacing: 0;
}
.pill {
  margin-top: 20px;
}
.gsound {
  position: absolute;
  left: max(24px, var(--sl));
  bottom: calc(22px + var(--sb));
  z-index: 1;
  min-height: 0;
  padding: 4px 6px;
  border: 0;
  border-radius: 0;
  background: rgba(15, 14, 19, 0.8);
  color: var(--fg2);
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.06em;
}
.gsound:hover {
  background: rgba(15, 14, 19, 0.8);
  color: var(--fg);
}
.gsound:focus-visible {
  outline: 2px solid var(--fg);
  outline-offset: 2px;
  box-shadow: none;
}
.gsound .state {
  display: inline-block;
  min-width: 3ch;
  color: var(--fg);
}
.keys {
  position: absolute;
  right: max(24px, var(--sr));
  bottom: calc(22px + var(--sb));
  z-index: 1;
  display: flex;
  gap: 18px;
  margin: 0;
  padding: 4px 6px;
  background: rgba(15, 14, 19, 0.8);
  color: var(--fg2);
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.06em;
}
kbd {
  display: inline-block;
  min-width: 18px;
  margin: 0 6px 0 0;
  padding: 3px 4px;
  border: 1px solid var(--fg3);
  font: inherit;
  text-align: center;
}
kbd + kbd {
  margin-left: -4px;
}
@media (max-width: 575px) {
  .served {
    flex-direction: column;
    align-items: flex-start;
    gap: 14px;
    height: auto;
  }
  .served .gname {
    height: 20px;
    margin-left: 0;
    padding-left: 0;
    border-left: 0;
  }
  .served ~ .stage {
    padding-top: calc(104px + var(--st));
  }
}
@media (pointer: coarse) {
  .back {
    min-height: 48px;
  }
  .keys {
    display: none;
  }
}
</style>
