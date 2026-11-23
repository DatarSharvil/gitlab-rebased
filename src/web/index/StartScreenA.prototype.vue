<script setup lang="ts">
// PROTOTYPE, not for main. Variant A, "Arcade title": one centred column over Boot. Level select
// swaps the menu for the level list in place, Esc or Back swaps it back.
import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue';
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
  invitation = undefined,
} = defineProps<{
  levels: readonly StoryLevel[];
  dashboardHref: string;
  whoseYear: string;
  invitation?: Invitation;
}>();

const emit = defineEmits<{ play: []; card: []; level: [index: number] }>();

const act = startActions({ play: () => emit('play'), card: () => emit('card'), level: (i) => emit('level', i) });
const menu = computed(() => menuOf(levels.length, invitation !== undefined));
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
  if (key === 'play') act.play();
  else if (key === 'levels') void open('levels', 1);
  else if (key === 'card') act.card();
};

const onMove = (event: KeyboardEvent) => moveIn(event, list.value, selected);

const hover = (index: number) => {
  selected.value = index;
  focusItem(list.value, index);
};

const back = () => {
  if (screen.value === 'levels') void open('menu', 1);
};

const hint = computed(() => {
  if (screen.value === 'menu') return menu.value[selected.value]?.hint ?? '';
  if (selected.value === 0) return 'Back to the title';
  return levels[selected.value - 1]?.objective ?? '';
});

onMounted(() => focusItem(list.value, 0));
</script>

<template>
  <section class="start-a game-tokens" aria-labelledby="start-a-title" @keydown.esc="back">
    <span class="lk" aria-hidden="true"><GameLockup /></span>
    <header class="title">
      <h1 id="start-a-title">Rebased</h1>
      <p class="whose">{{ whoseYear }}</p>
    </header>

    <nav
      ref="list"
      class="menu"
      :aria-label="screen === 'menu' ? 'Title menu' : 'Level select'"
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
    </nav>

    <p class="hint" aria-live="polite">{{ hint }}</p>
    <PlayYourOwn v-if="pill && screen === 'menu'" class="pill" :pill="pill" :whose-year="whoseYear" />

    <p class="keys" aria-hidden="true">
      <span><kbd>↑</kbd><kbd>↓</kbd> select</span>
      <span><kbd>⏎</kbd> confirm</span>
      <span v-if="screen === 'levels'"><kbd>esc</kbd> back</span>
    </p>
  </section>
</template>

<style scoped>
.start-a {
  position: absolute;
  inset: 0;
  z-index: 13;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0;
  overflow: auto;
  padding: calc(64px + var(--st)) max(20px, var(--sr)) calc(72px + var(--sb)) max(20px, var(--sl));
  background: radial-gradient(ellipse at 50% 45%, rgba(11, 12, 34, 0.7), rgba(11, 12, 34, 0.94) 70%);
  color: var(--fg);
  font-family: var(--f-mono);
  text-align: center;
}
.lk {
  position: absolute;
  left: max(24px, var(--sl));
  top: calc(24px + var(--st));
  height: 20px;
}
.title {
  margin-bottom: 44px;
}
h1 {
  margin: 0;
  font: 600 clamp(64px, min(12vw, 18vh), 148px) / 0.88 var(--f-sans);
  letter-spacing: -0.05em;
  text-shadow: 0 6px 0 var(--bg);
}
.whose {
  margin: 14px 0 0;
  color: var(--acc);
  font: 500 13px / 1 var(--f-mono);
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.menu {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  min-width: min(100%, 320px);
}
.item {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  min-height: 44px;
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
.item.on {
  color: var(--fg);
}
.item::before,
.item::after {
  content: '▶';
  color: var(--acc);
  font-size: 13px;
  visibility: hidden;
}
.item.on::before {
  visibility: visible;
  animation: blink 1s steps(1, end) infinite;
}
.level::after {
  display: none;
}
.item:focus-visible {
  outline: none;
}
.sub {
  margin: 0 0 10px;
  color: var(--acc);
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.16em;
  text-transform: uppercase;
}
.back {
  font-size: 13px;
}
.levels {
  display: flex;
  flex-direction: column;
  max-height: min(46vh, 420px);
  overflow: auto;
  margin-top: 6px;
  border-top: 1px solid var(--fg3);
  border-bottom: 1px solid var(--fg3);
}
.level {
  justify-content: flex-start;
  min-height: 38px;
  font-size: 15px;
  letter-spacing: 0.08em;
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
  margin: 22px 0 0;
  color: var(--fg2);
  font: 500 12px / 1.4 var(--f-mono);
  letter-spacing: 0.04em;
}
.pill {
  margin-top: 28px;
}
.keys {
  position: absolute;
  right: max(24px, var(--sr));
  bottom: calc(22px + var(--sb));
  display: flex;
  gap: 18px;
  margin: 0;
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
