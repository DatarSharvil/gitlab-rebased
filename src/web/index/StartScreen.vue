<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue';
import { measure } from '../components/measure';
import RebasedButton from '../components/rebased/RebasedButton.vue';
import GateCanvas from './GateCanvas.vue';
import GameLockup from './game/GameLockup.vue';
import './game/gameTokens.css';
import { padded } from './game/levelText';
import { type Invitation, pillOf } from './invitation';
import PlayYourOwn from './PlayYourOwn.vue';
import { cursorAfter, type MenuChoice, menuOf } from './startMenu';
import type { StoryLevel } from './storyLevels';

const {
  levels,
  dashboardHref,
  year,
  username,
  finished,
  invitation = undefined,
  fromLevel = false,
  yearChoices = undefined,
} = defineProps<{
  levels: readonly StoryLevel[];
  dashboardHref: string;
  year: string;
  username: string;
  finished: boolean;
  invitation?: Invitation;
  fromLevel?: boolean;
  /** PROTOTYPE (prototype/year-menu): offers Year select in the menu. */
  yearChoices?: readonly { year: string; label: string; current: boolean }[];
}>();

const emit = defineEmits<{ play: []; card: []; level: [index: number]; resume: []; year: [year: string] }>();

const YEAR_SELECT = { choice: 'years' as MenuChoice, label: 'Year select' };
const menu = computed(() => {
  const items = menuOf({ visitor: invitation !== undefined, finished, fromLevel });
  if ((yearChoices?.length ?? 0) < 2) return items;
  const dashboardAt = items.findIndex(({ choice }) => choice === 'dashboard');
  return [...items.slice(0, dashboardAt), YEAR_SELECT, ...items.slice(dashboardAt)];
});
const pickingYear = ref(false);
const pill = computed(() => pillOf(invitation, 'start'));
const levelSelectAt = computed(() => menu.value.findIndex(({ choice }) => choice === 'levels'));

const picking = ref(false);
const at = ref(0);
const nav = useTemplateRef<HTMLElement>('nav');

const items = () => [...(nav.value?.querySelectorAll<HTMLElement>('[data-item]') ?? [])];

const focusAt = (index: number, options?: FocusOptions) => {
  at.value = index;
  items()[index]?.focus(options);
};

const showing = async (levels: boolean, focused: number) => {
  picking.value = levels;
  await nextTick();
  focusAt(focused);
};

const FIRST_LEVEL = 1;
const openLevels = () => showing(true, FIRST_LEVEL);
const closeLevels = () => showing(false, Math.max(0, levelSelectAt.value));

const play = () => {
  measure('story_start', { from: 'play' });
  emit('play');
};

const pick = (index: number) => {
  if (index === 0) return play();
  measure('story_start', { from: 'level' });
  emit('level', index);
};

const card = () => {
  measure('story_start', { from: 'card' });
  emit('card');
};

const choose = (choice: MenuChoice) => {
  if (choice === 'resume') emit('resume');
  else if (choice === 'play') play();
  else if (choice === 'levels') void openLevels();
  else if (choice === 'card') card();
  else if ((choice as string) === 'years') {
    pickingYear.value = true;
    void nextTick(() => focusAt(1));
  }
  else measure('dashboard_open', { content_type: 'dashboard' });
};

const back = () => {
  if (pickingYear.value) {
    pickingYear.value = false;
    void nextTick(() => focusAt(Math.max(0, menu.value.findIndex(({ label }) => label === 'Year select'))));
  } else if (picking.value) void closeLevels();
  else if (fromLevel) emit('resume');
};

const moved = (event: KeyboardEvent) => {
  const to = cursorAfter(event.key, at.value, items().length);
  if (to === undefined) return;
  event.preventDefault();
  focusAt(to);
};

// A browser fires mouseenter, never mousemove, at an element that appears under a pointer at rest.
const pointed = (index: number) => {
  if (at.value !== index) focusAt(index, { preventScroll: true });
};

onMounted(() => focusAt(0, { preventScroll: true }));
</script>

<template>
  <section class="start-screen game-tokens" aria-labelledby="starth" @keydown.esc.stop="back">
    <div class="field" aria-hidden="true"><GateCanvas /></div>
    <p class="lockup">
      <GameLockup /><span class="gl-sr-only">GitLab</span>
      <slot name="year"><span class="gname" aria-hidden="true">Rebased {{ year }}</span></slot>
    </p>

    <div class="stage">
      <p class="tags" aria-hidden="true">
        <span>RB{{ year.slice(-2) }} · {{ levels.length }} levels</span><span>@{{ username }}</span>
      </p>
      <h1 id="starth" class="word"><i class="chip" aria-hidden="true"></i>Rebased</h1>
      <p class="gl-sr-only">@{{ username }}'s {{ year }}, {{ levels.length }} levels</p>

      <nav ref="nav" class="panel" :aria-label="picking ? 'Level select' : 'Main menu'" @keydown="moved">
        <template v-if="pickingYear">
          <h2 class="sub">Year select</h2>
          <RebasedButton
            data-item
            category="tertiary"
            :class="['item', 'back', { on: at === 0 }]"
            :tabindex="at === 0 ? 0 : -1"
            @focus="at = 0"
            @mousemove="pointed(0)"
            @click="back"
            >Back</RebasedButton
          >
          <ol class="levels">
            <li v-for="(choice, index) in yearChoices" :key="choice.year">
              <RebasedButton
                data-item
                category="tertiary"
                :class="['item', 'level', { on: index + 1 === at }]"
                :aria-current="choice.current ? 'page' : undefined"
                :tabindex="index + 1 === at ? 0 : -1"
                @focus="at = index + 1"
                @mousemove="pointed(index + 1)"
                @click="emit('year', choice.year)"
              >
                {{ choice.label }}
              </RebasedButton>
            </li>
          </ol>
        </template>
        <template v-else-if="!picking">
          <RebasedButton
            v-for="(item, index) in menu"
            :key="item.choice"
            data-item
            category="tertiary"
            :class="['item', { on: index === at }]"
            :href="item.choice === 'dashboard' ? dashboardHref : undefined"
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
          <h2 class="sub">Level select</h2>
          <RebasedButton
            data-item
            category="tertiary"
            :class="['item', 'back', { on: at === 0 }]"
            :tabindex="at === 0 ? 0 : -1"
            @focus="at = 0"
            @mousemove="pointed(0)"
            @click="back"
            >Back</RebasedButton
          >
          <ol class="levels">
            <li v-for="(level, index) in levels" :key="level.id">
              <RebasedButton
                data-item
                category="tertiary"
                :class="['item', 'level', { on: index + 1 === at }]"
                :tabindex="index + 1 === at ? 0 : -1"
                @focus="at = index + 1"
                @mousemove="pointed(index + 1)"
                @click="pick(index)"
              >
                <span class="n">{{ padded(level.hud.number) }}</span>{{ level.name }}
              </RebasedButton>
            </li>
          </ol>
        </template>
      </nav>

      <PlayYourOwn v-if="pill && !picking && !pickingYear" class="pill" :pill="pill" />
    </div>

    <p class="keys" aria-hidden="true">
      <span><kbd>↑</kbd><kbd>↓</kbd> select</span><span><kbd>⏎</kbd> confirm</span>
      <span v-if="picking || fromLevel"><kbd>esc</kbd> {{ picking ? 'back' : 'continue' }}</span>
    </p>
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
  z-index: 2;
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
.panel {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  width: min(100%, 460px);
  padding: 18px 0;
  background: #050408;
}
.item {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  width: 100%;
  height: auto;
  min-height: 46px;
  margin: 0;
  padding: 0 32px;
  border: 0;
  border-radius: 0;
  background: none;
  color: var(--fg2);
  font: 500 18px / 1 var(--f-mono);
  letter-spacing: 0.16em;
  text-decoration: none;
  white-space: normal;
  cursor: pointer;
}
.item::before,
.item::after {
  content: "▶" / "";
  color: var(--acc);
  font-size: 13px;
  visibility: hidden;
}
.item:hover,
.item:focus-visible {
  background: none;
  color: var(--fg);
  box-shadow: none;
  outline: none;
}
.item.on {
  color: var(--fg);
}
.item.on::before {
  visibility: visible;
  animation: blink 1s steps(1, end) infinite;
}
.sub {
  margin: 0 0 6px;
  color: var(--acc);
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.16em;
  text-align: center;
}
.back {
  min-height: 38px;
  font-size: 13px;
}
.levels {
  max-height: min(42vh, 400px);
  overflow: auto;
  margin: 4px 24px 0;
  padding: 0;
  border-top: 1px solid var(--fg3);
  list-style: none;
}
.level {
  justify-content: flex-start;
  min-height: 38px;
  padding: 0 8px;
  font-size: 15px;
  letter-spacing: 0.08em;
}
.level::after {
  display: none;
}
.n {
  color: var(--fg3);
  font-variant-numeric: tabular-nums;
}
.level[aria-current='page'] {
  color: var(--acc);
}
.level.on .n {
  color: var(--fg2);
}
.pill {
  margin-top: 20px;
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
@keyframes blink {
  50% {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .item.on::before {
    animation: none;
  }
}
@media (pointer: coarse) {
  .item {
    min-height: 48px;
  }
  .keys {
    display: none;
  }
}
</style>
