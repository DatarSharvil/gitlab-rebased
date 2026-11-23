<script setup lang="ts">
// PROTOTYPE, not for main. Variant B, "Console side menu": the menu down the left, Boot left
// visible on the right. Level select opens a second column beside the menu, and a detail panel
// describes whatever the cursor is on.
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

const menuAt = ref(0);
const levelAt = ref(0);
const region = ref<'menu' | 'levels'>('menu');
const menuEl = useTemplateRef<HTMLElement>('menuEl');
const levelsEl = useTemplateRef<HTMLElement>('levelsEl');

const openLevels = async () => {
  region.value = 'levels';
  menuAt.value = LEVEL_SELECT;
  levelAt.value = 0;
  await nextTick();
  focusItem(levelsEl.value, 0);
};

const closeLevels = () => {
  if (region.value !== 'levels') return;
  region.value = 'menu';
  menuAt.value = LEVEL_SELECT;
  focusItem(menuEl.value, LEVEL_SELECT);
};

const choose = (key: MenuKey) => {
  if (key === 'play') act.play();
  else if (key === 'levels') void openLevels();
  else if (key === 'card') act.card();
};

const onMenuMove = (event: KeyboardEvent) => moveIn(event, menuEl.value, menuAt);
const onLevelMove = (event: KeyboardEvent) => moveIn(event, levelsEl.value, levelAt);

const hoverMenu = (index: number) => {
  if (region.value === 'levels' && index !== LEVEL_SELECT) region.value = 'menu';
  menuAt.value = index;
  focusItem(menuEl.value, index);
};

const hoverLevel = (index: number) => {
  levelAt.value = index;
  focusItem(levelsEl.value, index);
};

const focused = computed(() => {
  if (region.value === 'levels') {
    const level = levels[levelAt.value];
    return level && { kind: 'level' as const, level };
  }
  const item = menu.value[menuAt.value];
  return item && { kind: 'menu' as const, item };
});

onMounted(() => focusItem(menuEl.value, 0));
</script>

<template>
  <section :class="['start-b', 'game-tokens', { drilled: region === 'levels' }]" aria-labelledby="start-b-title">
    <div class="panel">
      <span class="lk" aria-hidden="true"><GameLockup /></span>
      <header>
        <h1 id="start-b-title">Rebased</h1>
        <p class="whose">{{ whoseYear }}</p>
      </header>
      <nav ref="menuEl" class="menu" aria-label="Title menu" @keydown="onMenuMove">
        <template v-for="(item, index) in menu" :key="item.key">
          <a
            v-if="item.key === 'dashboard'"
            data-item
            :class="['item', { on: index === menuAt && region === 'menu' }]"
            :href="dashboardHref"
            :tabindex="index === menuAt ? 0 : -1"
            @mouseenter="hoverMenu(index)"
            @focus="menuAt = index"
            @click="act.dashboard"
          >
            <span>{{ item.label }}</span>
            <span class="cap" aria-hidden="true">↗</span>
          </a>
          <button
            v-else
            type="button"
            data-item
            :class="[
              'item',
              { on: index === menuAt && region === 'menu', open: item.key === 'levels' && region === 'levels' },
            ]"
            :tabindex="index === menuAt ? 0 : -1"
            :aria-expanded="item.key === 'levels' ? region === 'levels' : undefined"
            @mouseenter="hoverMenu(index)"
            @focus="menuAt = index"
            @click="choose(item.key)"
          >
            <span>{{ item.label }}</span>
            <span class="cap" aria-hidden="true">{{ item.key === 'levels' ? '›' : '⏎' }}</span>
          </button>
        </template>
      </nav>
      <PlayYourOwn v-if="pill" class="pill" :pill="pill" :whose-year="whoseYear" />
    </div>

    <nav
      v-if="region === 'levels'"
      ref="levelsEl"
      class="column"
      aria-label="Level select"
      @keydown="onLevelMove"
      @keydown.esc="closeLevels"
    >
      <button type="button" class="back" @click="closeLevels">‹ Back</button>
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
        <span>{{ level.name }}</span>
      </button>
    </nav>

    <aside v-if="focused" class="detail" aria-live="polite">
      <template v-if="focused.kind === 'level'">
        <p class="eyebrow">{{ padded(focused.level.hud.number) }} / {{ focused.level.hud.total }}</p>
        <p class="big">{{ focused.level.name }}</p>
        <p class="line">{{ focused.level.objective }}</p>
        <p class="code">{{ focused.level.code }}</p>
      </template>
      <template v-else>
        <p class="eyebrow">{{ whoseYear }}</p>
        <p class="big">{{ focused.item.label }}</p>
        <p class="line">{{ focused.item.hint }}</p>
      </template>
    </aside>

    <p class="keys" aria-hidden="true">
      <kbd>↑</kbd><kbd>↓</kbd> select <kbd>⏎</kbd> confirm <kbd>esc</kbd> back
    </p>
  </section>
</template>

<style scoped>
.start-b {
  position: absolute;
  inset: 0;
  z-index: 13;
  display: grid;
  grid-template-columns: minmax(300px, 420px) minmax(0, 320px) 1fr;
  grid-template-rows: 1fr;
  overflow: hidden;
  background: linear-gradient(
    90deg,
    rgba(11, 12, 34, 0.95) 0,
    rgba(11, 12, 34, 0.88) 34%,
    rgba(11, 12, 34, 0.35) 70%,
    rgba(11, 12, 34, 0.15) 100%
  );
  color: var(--fg);
  font-family: var(--f-mono);
}
.panel {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 28px;
  padding: calc(72px + var(--st)) 32px calc(72px + var(--sb)) max(48px, var(--sl));
}
.lk {
  position: absolute;
  left: max(48px, var(--sl));
  top: calc(28px + var(--st));
  height: 20px;
}
h1 {
  margin: 0;
  font: 600 clamp(48px, min(7vw, 12vh), 88px) / 0.9 var(--f-sans);
  letter-spacing: -0.05em;
}
.whose {
  margin: 10px 0 0;
  color: var(--fg2);
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.08em;
}
.menu {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.item {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 52px;
  padding: 0 0 0 20px;
  border: 0;
  border-radius: 0;
  background: rgba(247, 247, 245, 0.04);
  color: var(--fg2);
  font: 500 20px / 1 var(--f-sans);
  letter-spacing: -0.01em;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.item .cap {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  color: var(--fg3);
  font: 500 16px / 1 var(--f-mono);
}
.item.on {
  background: var(--fg);
  color: #18171d;
}
.item.on .cap {
  background: #18171d;
  color: var(--fg);
}
.item.open {
  background: rgba(247, 247, 245, 0.14);
  color: var(--fg);
  box-shadow: inset 3px 0 0 var(--acc);
}
.item:focus-visible,
.row:focus-visible {
  outline: 2px solid var(--fg);
  outline-offset: 2px;
}
.pill {
  align-self: flex-start;
}
.column {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 2px;
  overflow: auto;
  padding: calc(72px + var(--st)) 16px calc(72px + var(--sb));
  border-left: 1px solid var(--fg3);
  background: rgba(11, 12, 34, 0.78);
}
.back {
  align-self: flex-start;
  margin-bottom: 10px;
  padding: 6px 0;
  border: 0;
  background: none;
  color: var(--fg2);
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.06em;
  cursor: pointer;
}
.row {
  display: grid;
  grid-template-columns: 34px 1fr;
  align-items: baseline;
  min-height: 40px;
  padding: 8px 12px;
  border: 0;
  background: none;
  color: var(--fg2);
  font: 500 16px / 1.2 var(--f-sans);
  text-align: left;
  cursor: pointer;
}
.row .n {
  color: var(--fg3);
  font: 500 12px / 1 var(--f-mono);
  font-variant-numeric: tabular-nums;
}
.row.on {
  background: var(--fg);
  color: #18171d;
}
.row.on .n {
  color: #18171d;
}
.detail {
  align-self: end;
  justify-self: end;
  width: min(100%, 360px);
  margin: 0 max(48px, var(--sr)) calc(72px + var(--sb)) 24px;
  padding: 18px 22px;
  border-left: 3px solid var(--acc);
  background: rgba(11, 12, 34, 0.82);
}
.detail p {
  margin: 0;
}
.eyebrow {
  color: var(--acc);
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.big {
  margin-top: 10px !important;
  font: 600 32px / 1.05 var(--f-sans);
  letter-spacing: -0.03em;
}
.line {
  margin-top: 10px !important;
  color: var(--fg2);
  font: 500 13px / 1.4 var(--f-mono);
}
.code {
  margin-top: 14px !important;
  color: var(--fg3);
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.1em;
}
.keys {
  position: absolute;
  left: max(48px, var(--sl));
  bottom: calc(24px + var(--sb));
  margin: 0;
  color: var(--fg2);
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.06em;
}
kbd {
  display: inline-block;
  min-width: 18px;
  margin: 0 2px 0 8px;
  padding: 3px 4px;
  border: 1px solid var(--fg3);
  font: inherit;
}
kbd:first-child {
  margin-left: 0;
}
kbd + kbd {
  margin-left: 2px;
}
@media (max-width: 760px) {
  .start-b {
    grid-template-columns: 1fr;
    background: rgba(11, 12, 34, 0.9);
  }
  .panel {
    padding: calc(72px + var(--st)) max(20px, var(--sr)) calc(40px + var(--sb)) max(20px, var(--sl));
  }
  .lk {
    left: max(20px, var(--sl));
  }
  .drilled .panel,
  .detail,
  .keys {
    display: none;
  }
  .column {
    grid-row: 1;
    grid-column: 1;
    padding: calc(72px + var(--st)) max(20px, var(--sr)) calc(40px + var(--sb)) max(20px, var(--sl));
    border-left: 0;
  }
  .row {
    min-height: 48px;
  }
}
</style>
