<script setup lang="ts">
// PROTOTYPE, not for main. Variant A, "Arcade title", round 2: the sign-in page's field and lockup,
// the branded title as on the loader's "Ready", and one menu in a black panel. Level select swaps the
// menu for the level list in place. An owner who has not finished the run yet only gets Start.
import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue';
import GateCanvas from './GateCanvas.vue';
import GameLockup from './game/GameLockup.vue';
import './game/gameTokens.css';
import { padded } from './game/levelText';
import { type Invitation, pillOf } from './invitation';
import PlayYourOwn from './PlayYourOwn.vue';
import { focusItem, type MenuKey, menuOf, moveIn, startActions } from './startMenu.prototype';
import type { StoryLevel } from './storyLevels';

const {
  levels,
  dashboardHref,
  whoseYear,
  year,
  username,
  finished,
  invitation = undefined,
  paused = false,
} = defineProps<{
  levels: readonly StoryLevel[];
  dashboardHref: string;
  whoseYear: string;
  year: string;
  username: string;
  finished: boolean;
  invitation?: Invitation;
  paused?: boolean;
}>();

const emit = defineEmits<{ play: []; card: []; level: [index: number]; resume: [] }>();

const act = startActions({ play: () => emit('play'), card: () => emit('card'), level: (i) => emit('level', i) });
const visitor = computed(() => invitation !== undefined);
const unlocked = computed(() => visitor.value || finished);
const menu = computed(() => menuOf(levels.length, visitor.value, unlocked.value, paused));
const pill = computed(() => pillOf(invitation, 'start'));

const screen = ref<'menu' | 'levels'>('menu');
const selected = ref(0);
const list = useTemplateRef<HTMLElement>('list');

const open = async (to: 'menu' | 'levels', at: number) => {
  screen.value = to;
  selected.value = at;
  await nextTick();
  focusItem(list.value, at);
};

const choose = (key: MenuKey) => {
  if (key === 'resume') emit('resume');
  else if (key === 'play') act.play();
  else if (key === 'levels') void open('levels', 1);
  else if (key === 'card') act.card();
};

const levelSelectAt = computed(() =>
  Math.max(
    0,
    menu.value.findIndex(({ key }) => key === 'levels'),
  ),
);

const onMove = (event: KeyboardEvent) => moveIn(event, list.value, selected);

const hover = (index: number) => {
  selected.value = index;
  focusItem(list.value, index);
};

const back = () => {
  if (screen.value === 'levels') void open('menu', levelSelectAt.value);
  else if (paused) emit('resume');
};

const hint = computed(() => {
  if (screen.value === 'levels') {
    if (selected.value === 0) return 'Back to the menu';
    return levels[selected.value - 1]?.objective ?? '';
  }
  return menu.value[selected.value]?.hint ?? '';
});

onMounted(() => focusItem(list.value, 0));
</script>

<template>
  <section class="start-a game-tokens" aria-labelledby="start-a-title" @keydown.esc="back">
    <div class="field" aria-hidden="true"><GateCanvas /></div>

    <p class="lockup">
      <GameLockup /><span class="gl-sr-only">GitLab</span>
      <span class="gname" aria-hidden="true">Rebased {{ year }}</span>
    </p>

    <div class="stage">
      <div class="meta" aria-hidden="true">
        <span class="tag">RB{{ year.slice(-2) }} · {{ levels.length }} levels</span>
        <span class="tag">@{{ username }}</span>
      </div>
      <h1 id="start-a-title" class="word">
        <i class="chip" aria-hidden="true"></i><span>Rebased</span>
      </h1>
      <p class="gl-sr-only">{{ whoseYear }}</p>

      <nav
        ref="list"
        class="panel"
        :aria-label="screen === 'menu' ? 'Main menu' : 'Level select'"
        @keydown="onMove"
      >
        <template v-if="screen === 'menu'">
          <template v-for="(item, index) in menu" :key="item.key">
            <a
              v-if="item.key === 'dashboard'"
              data-item
              :class="['item', { on: index === selected }]"
              :href="dashboardHref"
              :tabindex="index === selected ? 0 : -1"
              @mouseenter="hover(index)"
              @focus="selected = index"
              @click="act.dashboard"
              >{{ item.label }}</a
            >
            <button
              v-else
              type="button"
              data-item
              :class="['item', { on: index === selected }]"
              :tabindex="index === selected ? 0 : -1"
              @mouseenter="hover(index)"
              @focus="selected = index"
              @click="choose(item.key)"
            >
              {{ item.label }}
            </button>
          </template>
        </template>
        <template v-else>
          <p class="sub">Level select</p>
          <button
            type="button"
            data-item
            :class="['item', 'back', { on: selected === 0 }]"
            :tabindex="selected === 0 ? 0 : -1"
            @mouseenter="hover(0)"
            @focus="selected = 0"
            @click="back"
          >
            Back
          </button>
          <div class="levels">
            <button
              v-for="(level, index) in levels"
              :key="level.id"
              type="button"
              data-item
              :class="['item', 'level', { on: index + 1 === selected }]"
              :tabindex="index + 1 === selected ? 0 : -1"
              @mouseenter="hover(index + 1)"
              @focus="selected = index + 1"
              @click="act.level(index)"
            >
              <span class="n">{{ padded(level.hud.number) }}</span>
              <span>{{ level.name }}</span>
            </button>
          </div>
        </template>
        <p class="hint" aria-live="polite">{{ hint }}</p>
      </nav>

      <PlayYourOwn v-if="pill && screen === 'menu'" class="pill" :pill="pill" :whose-year="whoseYear" />
    </div>

    <p class="keys" aria-hidden="true">
      <span v-if="menu.length > 1 || screen === 'levels'"><kbd>↑</kbd><kbd>↓</kbd> select</span>
      <span><kbd>⏎</kbd> {{ menu.length > 1 || screen === 'levels' ? 'confirm' : 'start' }}</span>
      <span v-if="screen === 'levels' || paused"><kbd>esc</kbd> {{ screen === 'levels' ? 'back' : 'continue' }}</span>
    </p>
  </section>
</template>

<style scoped>
.start-a {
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
.meta {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  width: min(100%, 460px);
  margin-bottom: 18px;
}
.tag {
  padding: 3px 6px;
  background: rgba(15, 14, 19, 0.8);
  color: var(--fg2);
  font: 500 10px / 1 var(--f-mono);
  letter-spacing: 0.08em;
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
  content: '';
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
  padding: 18px 0 0;
  background: #050408;
}
.item {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  min-height: 46px;
  padding: 0 32px;
  border: 0;
  background: none;
  color: var(--fg2);
  font: 500 18px / 1 var(--f-mono);
  letter-spacing: 0.16em;
  text-decoration: none;
  text-transform: uppercase;
  cursor: pointer;
}
.item::before,
.item::after {
  content: '▶';
  color: var(--acc);
  font-size: 13px;
  visibility: hidden;
}
.item.on {
  color: var(--fg);
}
.item.on::before {
  visibility: visible;
  animation: blink 1s steps(1, end) infinite;
}
.item:focus-visible {
  outline: none;
}
.sub {
  margin: 0 0 6px;
  color: var(--acc);
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.16em;
  text-align: center;
  text-transform: uppercase;
}
.back {
  min-height: 38px;
  font-size: 13px;
}
.levels {
  display: flex;
  flex-direction: column;
  max-height: min(42vh, 400px);
  overflow: auto;
  margin: 4px 24px 0;
  border-top: 1px solid var(--fg3);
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
.level .n {
  color: var(--fg3);
  font-variant-numeric: tabular-nums;
}
.level.on .n {
  color: var(--fg2);
}
.hint {
  min-height: 1.4em;
  margin: 14px 0 0;
  padding: 12px 24px 14px;
  border-top: 1px solid rgba(247, 247, 245, 0.08);
  color: var(--fg2);
  font: 500 12px / 1.4 var(--f-mono);
  letter-spacing: 0.04em;
  text-align: center;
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
  .keys {
    display: none;
  }
}
</style>
