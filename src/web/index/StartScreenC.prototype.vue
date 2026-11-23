<script setup lang="ts">
// PROTOTYPE, not for main. Variant C, "Press start": a title card that waits for Enter, then a
// boxed menu window with number hotkeys. Level select opens a second window over the first, and a
// status bar along the bottom carries the year and the visitor pill.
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

const LEVEL_SELECT = 1;

const screen = ref<'press' | 'menu' | 'levels'>('press');
const menuAt = ref(0);
const levelAt = ref(0);
const pressEl = useTemplateRef<HTMLButtonElement>('pressEl');
const menuEl = useTemplateRef<HTMLElement>('menuEl');
const levelsEl = useTemplateRef<HTMLElement>('levelsEl');

const toMenu = async (at = 0) => {
  screen.value = 'menu';
  menuAt.value = at;
  await nextTick();
  focusItem(menuEl.value, at);
};

const toLevels = async () => {
  screen.value = 'levels';
  menuAt.value = LEVEL_SELECT;
  levelAt.value = 0;
  await nextTick();
  focusItem(levelsEl.value, 0);
};

const choose = (key: MenuKey) => {
  if (key === 'play') act.play();
  else if (key === 'levels') void toLevels();
  else if (key === 'card') act.card();
};

const onMenuMove = (event: KeyboardEvent) => moveIn(event, menuEl.value, menuAt);
const onLevelMove = (event: KeyboardEvent) => moveIn(event, levelsEl.value, levelAt);

const hoverMenu = (index: number) => {
  if (screen.value !== 'menu') return;
  menuAt.value = index;
  focusItem(menuEl.value, index);
};

const hoverLevel = (index: number) => {
  levelAt.value = index;
  focusItem(levelsEl.value, index);
};

const hotkey = (event: KeyboardEvent) => {
  if (screen.value !== 'menu') return;
  const index = Number(event.key) - 1;
  const item = menu.value[index];
  if (!Number.isInteger(index) || !item) return;
  event.preventDefault();
  menuAt.value = index;
  focusItem(menuEl.value, index);
  if (item.key === 'dashboard') menuEl.value?.querySelectorAll<HTMLElement>('[data-item]')[index]?.click();
  else choose(item.key);
};

const back = () => {
  if (screen.value === 'levels') void toMenu(LEVEL_SELECT);
  else if (screen.value === 'menu') {
    screen.value = 'press';
    void nextTick(() => pressEl.value?.focus({ preventScroll: true }));
  }
};

onMounted(() => pressEl.value?.focus({ preventScroll: true }));
</script>

<template>
  <section
    :class="['start-c', 'game-tokens', `is-${screen}`]"
    aria-labelledby="start-c-title"
    @keydown="hotkey"
    @keydown.esc="back"
  >
    <span class="lk" aria-hidden="true"><GameLockup /></span>
    <header class="title">
      <h1 id="start-c-title">REBASED</h1>
      <p class="year">{{ whoseYear }}</p>
    </header>

    <button v-if="screen === 'press'" ref="pressEl" type="button" class="press" @click="toMenu()">
      <span class="keyboard">Press Enter</span>
      <span class="touch">Tap to start</span>
    </button>

    <div v-else class="windows">
      <nav ref="menuEl" class="win main" aria-label="Title menu" @keydown="onMenuMove">
        <template v-for="(item, index) in menu" :key="item.key">
          <a
            v-if="item.key === 'dashboard'"
            data-item
            :class="['item', { on: index === menuAt }]"
            :href="dashboardHref"
            :tabindex="index === menuAt ? 0 : -1"
            @mouseenter="hoverMenu(index)"
            @focus="menuAt = index"
            @click="act.dashboard"
          >
            <span class="hk">{{ index + 1 }}</span>{{ item.label }}
          </a>
          <button
            v-else
            type="button"
            data-item
            :class="['item', { on: index === menuAt, open: item.key === 'levels' && screen === 'levels' }]"
            :tabindex="index === menuAt ? 0 : -1"
            @mouseenter="hoverMenu(index)"
            @focus="menuAt = index"
            @click="choose(item.key)"
          >
            <span class="hk">{{ index + 1 }}</span>{{ item.label }}
          </button>
        </template>
        <p class="hint">{{ menu[menuAt]?.hint }}</p>
      </nav>

      <nav
        v-if="screen === 'levels'"
        ref="levelsEl"
        class="win sub"
        aria-label="Level select"
        @keydown="onLevelMove"
      >
        <p class="caption">Level select</p>
        <div class="rows">
          <button
            v-for="(level, index) in levels"
            :key="level.id"
            type="button"
            data-item
            :class="['row', { on: index === levelAt }]"
            :tabindex="index === levelAt ? 0 : -1"
            @mouseenter="hoverLevel(index)"
            @focus="levelAt = index"
            @click="act.level(index)"
          >
            <span class="n">{{ padded(level.hud.number) }}</span>
            <span class="nm">{{ level.name }}</span>
            <span class="lead" aria-hidden="true"></span>
            <span class="code">{{ level.code }}</span>
          </button>
        </div>
        <p class="hint">{{ levels[levelAt]?.objective }}</p>
      </nav>
    </div>

    <footer class="status">
      <span>{{ whoseYear }} · {{ levels.length }} levels</span>
      <PlayYourOwn v-if="pill" class="pill" :pill="pill" :whose-year="whoseYear" />
      <span class="keys" aria-hidden="true">
        <template v-if="screen === 'press'">⏎ start</template>
        <template v-else>↑↓ select · ⏎ confirm · 1–4 jump · esc back</template>
      </span>
    </footer>
  </section>
</template>

<style scoped>
.start-c {
  position: absolute;
  inset: 0;
  z-index: 13;
  display: flex;
  flex-direction: column;
  align-items: center;
  overflow: auto;
  padding: calc(72px + var(--st)) max(20px, var(--sr)) 0 max(20px, var(--sl));
  background: rgba(11, 12, 34, 0.86);
  color: var(--fg);
  font-family: var(--f-mono);
}
.lk {
  position: absolute;
  left: max(24px, var(--sl));
  top: calc(24px + var(--st));
  height: 20px;
}
.title {
  margin-top: auto;
  text-align: center;
  transition: transform 0.2s steps(3, end);
}
.is-menu .title,
.is-levels .title {
  margin-top: 0;
}
h1 {
  margin: 0;
  font: 700 clamp(56px, min(11vw, 17vh), 136px) / 0.9 var(--f-mono);
  letter-spacing: 0.06em;
  text-shadow:
    5px 5px 0 var(--bg),
    10px 10px 0 rgba(251, 128, 23, 0.55);
}
.year {
  margin: 18px 0 0;
  color: var(--acc);
  font: 500 13px / 1 var(--f-mono);
  letter-spacing: 0.2em;
  text-transform: uppercase;
}
.press {
  margin: 48px 0 auto;
  padding: 12px 20px;
  border: 0;
  background: none;
  color: var(--fg);
  font: 600 16px / 1 var(--f-mono);
  letter-spacing: 0.24em;
  text-transform: uppercase;
  cursor: pointer;
  animation: blink 1.1s steps(1, end) infinite;
}
.press:focus-visible {
  outline: 2px solid var(--fg3);
  outline-offset: 4px;
}
.press .touch {
  display: none;
}
@media (pointer: coarse) {
  .press .keyboard {
    display: none;
  }
  .press .touch {
    display: inline;
  }
}
.windows {
  position: relative;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  margin: 40px 0 auto;
}
.win {
  display: flex;
  flex-direction: column;
  min-width: 300px;
  padding: 16px 18px 14px;
  background: var(--ink);
  box-shadow:
    0 0 0 2px var(--fg),
    0 0 0 5px var(--ink),
    0 0 0 7px var(--fg2),
    10px 12px 0 7px rgba(0, 0, 0, 0.45);
}
.sub {
  position: relative;
  z-index: 1;
  width: min(420px, calc(100vw - 40px));
  margin: 36px 0 0 -16px;
}
.item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 40px;
  padding: 0 12px 0 28px;
  border: 0;
  background: none;
  color: var(--fg2);
  font: 500 16px / 1 var(--f-mono);
  letter-spacing: 0.1em;
  text-align: left;
  text-decoration: none;
  text-transform: uppercase;
  cursor: pointer;
}
.item .hk {
  color: var(--fg3);
  font-size: 12px;
}
.item.on {
  color: var(--fg);
}
.item.on::before,
.row.on::before {
  content: '▶';
  position: absolute;
  left: 6px;
  color: var(--acc);
  font-size: 12px;
  animation: blink 1s steps(1, end) infinite;
}
.item.open {
  color: var(--acc);
}
.item.open::before {
  animation: none;
}
.item:focus-visible,
.row:focus-visible {
  outline: 1px dashed var(--fg3);
  outline-offset: -1px;
}
.hint {
  min-height: 2.8em;
  max-width: 300px;
  margin: 10px 0 0;
  padding-top: 10px;
  border-top: 1px dashed var(--fg3);
  color: var(--fg2);
  font: 500 12px / 1.4 var(--f-mono);
}
.caption {
  margin: 0 0 8px;
  color: var(--acc);
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.16em;
  text-transform: uppercase;
}
.rows {
  display: flex;
  flex-direction: column;
  max-height: min(44vh, 380px);
  overflow: auto;
}
.row {
  position: relative;
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-height: 34px;
  padding: 8px 8px 8px 28px;
  border: 0;
  background: none;
  color: var(--fg2);
  font: 500 14px / 1 var(--f-mono);
  letter-spacing: 0.04em;
  text-align: left;
  cursor: pointer;
}
.row.on {
  color: var(--fg);
}
.row .n {
  color: var(--fg3);
}
.lead {
  flex: 1;
  min-width: 16px;
  border-bottom: 2px dotted var(--fg3);
}
.code {
  color: var(--fg3);
  font-size: 11px;
}
.status {
  position: sticky;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  min-height: 64px;
  gap: 12px 24px;
  width: calc(100% + 2 * max(20px, var(--sl)));
  margin-top: 32px;
  padding: 12px max(24px, var(--sr)) calc(12px + var(--sb)) max(24px, var(--sl));
  border-top: 2px solid var(--fg3);
  background: var(--ink);
  color: var(--fg2);
  font: 500 11px / 1.3 var(--f-mono);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.status .pill {
  margin-right: auto;
  text-transform: none;
}
@keyframes blink {
  50% {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .press,
  .item.on::before,
  .row.on::before {
    animation: none;
  }
  .title {
    transition: none;
  }
}
@media (max-width: 640px) {
  .windows {
    flex-direction: column;
    align-items: stretch;
    width: 100%;
  }
  .is-levels .main {
    display: none;
  }
  .sub {
    width: auto;
    margin: 0;
  }
  .item,
  .row {
    min-height: 48px;
  }
  .status .keys {
    display: none;
  }
}
</style>
