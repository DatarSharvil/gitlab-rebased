<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue';
import { measure } from '../components/measure';
import RebasedButton from '../components/rebased/RebasedButton.vue';
import EnterMark from './game/EnterMark.vue';
import GameLockup from './game/GameLockup.vue';
import './game/gameButtons.css';
import './game/gameTokens.css';
import { padded } from './game/levelText';
import { type Invitation, pillOf } from './invitation';
import PlayYourOwn from './PlayYourOwn.vue';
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

const pill = computed(() => pillOf(invitation, 'start'));
const rows = computed(() => Math.ceil(levels.length / 2));
const focused = ref(0);

const playButton = useTemplateRef<InstanceType<typeof RebasedButton>>('playButton');
const list = useTemplateRef<HTMLOListElement>('list');

const play = () => {
  measure('story_start', { from: 'play' });
  emit('play');
};

const card = () => {
  measure('story_start', { from: 'card' });
  emit('card');
};

const pick = (index: number) => {
  if (index === 0) return play();
  measure('story_start', { from: 'level' });
  emit('level', index);
};

const moveFocus = (event: KeyboardEvent) => {
  const element = list.value;
  if (!element) return;
  const last = levels.length - 1;
  const across = getComputedStyle(element).gridTemplateColumns.split(' ').length > 1 ? rows.value : 1;
  const to = {
    ArrowDown: focused.value + 1,
    ArrowUp: focused.value - 1,
    ArrowRight: focused.value + across,
    ArrowLeft: focused.value - across,
    Home: 0,
    End: last,
  }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  if (to < 0 || to > last) return;
  focused.value = to;
  element.querySelectorAll('button')[to]?.focus();
};

onMounted(() => {
  (playButton.value?.$el as HTMLElement | undefined)?.focus({ preventScroll: true });
});
</script>

<template>
  <section class="start-screen game-tokens" aria-labelledby="starth">
    <span class="lk" aria-hidden="true"><GameLockup /></span>
    <h1 id="starth">Rebased</h1>
    <div class="acts">
      <RebasedButton ref="playButton" class="actmain" @click="play">
        <span>Play</span><span class="gkey" aria-hidden="true"><EnterMark /></span>
      </RebasedButton>
      <PlayYourOwn v-if="pill" :pill="pill" :whose-year="whoseYear" />
      <div class="actlinks">
        <RebasedButton class="glink" category="tertiary" @click="card">Skip to the card</RebasedButton>
        <RebasedButton
          class="glink"
          category="tertiary"
          :href="dashboardHref"
          @click="measure('dashboard_open', { content_type: 'dashboard' })"
        >
          Dashboard
        </RebasedButton>
      </div>
    </div>
    <section class="picker" aria-labelledby="levelsh">
      <h2 id="levelsh">levels</h2>
      <ol ref="list" :style="{ '--rows': rows }" @keydown="moveFocus">
        <li v-for="(level, index) in levels" :key="level.id">
          <RebasedButton
            class="lv"
            category="tertiary"
            :tabindex="index === focused ? 0 : -1"
            @focus="focused = index"
            @click="pick(index)"
          >
            <span class="n">{{ padded(level.hud.number) }}</span>
            <span class="nm">{{ level.name }}</span>
            <span class="ob">{{ level.objective }}</span>
          </RebasedButton>
        </li>
      </ol>
    </section>
  </section>
</template>

<style scoped>
.start-screen {
  position: absolute;
  inset: 0;
  z-index: 13;
  overflow: auto;
  padding: calc(96px + var(--st)) max(56px, var(--sr)) calc(56px + var(--sb)) max(56px, var(--sl));
  background: rgba(11, 12, 34, 0.82);
  color: var(--fg);
  font-family: var(--f-mono);
}
.lk {
  position: absolute;
  left: max(24px, var(--sl));
  top: calc(24px + var(--st));
  display: block;
  height: 20px;
}
h1 {
  margin: 0 0 28px;
  font: 600 clamp(56px, min(9vw, 16vh), 120px) / 0.9 var(--f-sans);
  letter-spacing: -0.05em;
}
.acts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px 28px;
  max-width: 880px;
  margin-bottom: 56px;
}
.actmain {
  flex: none;
}
.actlinks {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 22px;
}
.picker {
  max-width: 880px;
  padding-top: 20px;
  border-top: 1px solid rgba(247, 247, 245, 0.14);
}
h2 {
  margin: 0 0 12px;
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  color: var(--fg2);
}
ol {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: repeat(var(--rows), auto);
  grid-auto-flow: column;
  column-gap: 40px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.lv {
  display: grid;
  grid-template-columns: 36px 1fr auto;
  column-gap: 12px;
  align-items: baseline;
  justify-content: stretch;
  width: 100%;
  height: auto;
  min-height: 0;
  margin: 0;
  padding: 10px 8px;
  border: 0;
  border-bottom: 1px solid rgba(247, 247, 245, 0.14);
  border-radius: 0;
  background: none;
  color: var(--fg);
  font: inherit;
  text-align: left;
  white-space: normal;
}
.lv:hover,
.lv:focus-visible {
  background: #131218;
  color: var(--fg);
}
.lv:focus-visible {
  outline: 2px solid var(--fg);
  outline-offset: -2px;
}
.n {
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.04em;
  color: var(--fg2);
  font-variant-numeric: tabular-nums;
}
.nm {
  font: 500 16px / 1.25 var(--f-sans);
  letter-spacing: -0.01em;
}
.ob {
  font: 500 11px / 1.35 var(--f-mono);
  letter-spacing: 0.03em;
  color: var(--fg2);
}
@media (max-width: 640px) {
  .start-screen {
    padding: calc(76px + var(--st)) max(20px, var(--sr)) calc(32px + var(--sb)) max(20px, var(--sl));
  }
  .lk {
    left: max(20px, var(--sl));
    top: calc(22px + var(--st));
  }
  h1 {
    font-size: 64px;
  }
  .acts {
    flex-direction: column;
    align-items: stretch;
    margin-bottom: 40px;
  }
  .acts .actmain {
    width: 100%;
  }
  .acts .invite-pill {
    justify-content: space-between;
  }
  .actlinks {
    gap: 4px 22px;
  }
  .actlinks .glink {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }
  ol {
    grid-template-columns: 1fr;
    grid-template-rows: none;
    grid-auto-flow: row;
  }
  .lv {
    min-height: 44px;
  }
}
</style>
