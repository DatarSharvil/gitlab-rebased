<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import EnterBar from '~/web/components/EnterBar.vue';
import ArchetypeEmblem from '~/web/components/readerCard/ArchetypeEmblem.vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import { ARCHETYPE_TITLES } from '~/web/index/archetype';
import type { Application } from '../authorising/authorisation';
import { browser } from '../authorising/browser';
import { useViewer } from '../authorising/useViewer';
import { GAME_PATH, LEADERBOARD_PATH } from '../serving/bugRunBoard';
import StorySurface from '../surface/StorySurface.vue';
import { backFrom, placeOver, type Shown } from './reading';

interface Props {
  shown: Shown;
  signedIn?: boolean;
  application?: Application;
}

const props = defineProps<Props>();

const { signIn, failure } = useViewer(() => props.application);

const turning = ref(false);

const back = ref('/');

const board = computed((): Shown => (turning.value ? { kind: 'loading' } : props.shown));

const search = ref('');

watch(
  () => props.shown,
  (shown) => {
    search.value = shown.kind === 'board' ? shown.search : '';
  },
  { immediate: true },
);

const twoDigits = (figure: number): string => String(figure).padStart(2, '0');

const readout = computed(() =>
  board.value.kind === 'board' ? `PAGE ${twoDigits(board.value.page)} / ${twoDigits(board.value.pages)}` : undefined,
);

const SCORE = new Intl.NumberFormat('en-US');

const place = computed(() => (board.value.kind === 'board' ? placeOver(board.value) : undefined));

const turnPage = (): void => {
  turning.value = true;
};

onMounted(() => {
  back.value = backFrom(browser().tab, document.referrer, location.origin);
  addEventListener('pageshow', (event) => {
    if (event.persisted) turning.value = false;
  });
});
</script>

<template>
  <StorySurface greeting="Leaderboard" :readout="readout">
    <p class="eyebrow">Bug run · all time</p>

    <form class="search" method="get" :action="LEADERBOARD_PATH" aria-label="Search the board" @submit="turnPage">
      <label class="gl-sr-only" for="board-search">Search usernames</label>
      <input
        id="board-search"
        v-model="search"
        class="field"
        type="search"
        name="q"
        maxlength="255"
        placeholder="Search usernames"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
      />
      <RebasedButton class="find" type="submit">Search</RebasedButton>
    </form>

    <p v-if="board.kind === 'loading'" class="state" role="status">
      <s class="spin" aria-hidden="true"><span></span><span></span><span></span><span></span></s>
      Reading the board…
    </p>

    <p v-else-if="board.kind === 'failed'" class="state" role="alert">
      The board could not be read just now. Try again in a moment.
    </p>

    <template v-else-if="board.kind === 'board'">
      <p v-if="place" class="place">
        <RebasedButton
          v-if="place.kind === 'placed'"
          class="glink"
          category="tertiary"
          :href="place.at"
          @click="turnPage"
          >You’re #{{ place.rank }} with {{ SCORE.format(place.score) }}</RebasedButton
        >
        <RebasedButton v-else class="glink" category="tertiary" :href="GAME_PATH"
          >You’re not on the board yet. Play a round</RebasedButton
        >
      </p>

      <p v-if="board.rows.length === 0" class="state">
        <template v-if="board.search">
          Nobody on the board matches “{{ board.search }}”.
          <RebasedButton class="glink" category="tertiary" :href="LEADERBOARD_PATH" @click="turnPage"
            >Show everyone</RebasedButton
          >
        </template>
        <template v-else-if="board.place?.kind === 'unplaced'">
          Nobody is on the board yet.
          <RebasedButton class="glink" category="tertiary" :href="GAME_PATH">Play a round to be first</RebasedButton>
        </template>
        <template v-else>Nobody is on the board yet. A signed-in round puts you first.</template>
      </p>

      <table v-else class="board">
        <caption class="gl-sr-only">
          {{ board.search ? `Players matching “${board.search}”` : 'Every player' }}, page {{ board.page }} of
          {{ board.pages }}
        </caption>
        <thead class="gl-sr-only">
          <tr>
            <th scope="col">Rank</th>
            <th scope="col">Archetype</th>
            <th scope="col">Username</th>
            <th scope="col">Score</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in board.rows" :key="row.subjectId" :class="{ yours: row.yours }">
            <td :class="['rank', { podium: row.rank <= 3 }]">{{ twoDigits(row.rank) }}</td>
            <td class="emblem">
              <component :is="row.report ? 'a' : 'span'" v-if="row.archetype" class="mark" :href="row.report">
                <ArchetypeEmblem :archetype="row.archetype" />
                <span class="gl-sr-only">{{ ARCHETYPE_TITLES[row.archetype] }}</span>
                <span v-if="row.report" class="gl-sr-only">, {{ row.username }}’s Rebased year</span>
              </component>
            </td>
            <th class="name" scope="row">
              <a v-if="row.profile" class="who" :href="row.profile">{{ row.username }}</a
              ><template v-else>{{ row.username }}</template> <span v-if="row.yours" class="you">you</span>
            </th>
            <td class="score">{{ SCORE.format(row.score) }}</td>
          </tr>
        </tbody>
      </table>

      <nav v-if="board.pages > 1" class="pager" aria-label="Pages of the board">
        <RebasedButton
          class="turn"
          category="tertiary"
          :href="board.previous"
          :disabled="!board.previous"
          @click="board.previous && turnPage()"
          >Previous</RebasedButton
        >
        <span class="at">{{ twoDigits(board.page) }} / {{ twoDigits(board.pages) }}</span>
        <RebasedButton
          class="turn"
          category="tertiary"
          :href="board.next"
          :disabled="!board.next"
          @click="board.next && turnPage()"
          >Next</RebasedButton
        >
      </nav>
    </template>

    <p class="foot">
      <RebasedButton class="glink" category="tertiary" :href="back">Back</RebasedButton>
    </p>

    <p v-if="failure" class="failure" role="alert">{{ failure }}</p>

    <template v-if="signedIn === false" #bar>
      <EnterBar prompt @click="signIn">Sign in to join</EnterBar>
    </template>
  </StorySurface>
</template>

<style scoped>
.eyebrow {
  margin: -4px 0 20px;
  color: var(--fg2);
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.16em;
}
.search {
  display: flex;
  gap: 8px;
  margin: 0 0 18px;
}
.field {
  flex: 1 1 0;
  min-width: 0;
  height: 44px;
  padding: 0 12px;
  border: 1px solid var(--fg3);
  border-radius: 0;
  background: rgba(24, 23, 29, 0.9);
  color: var(--fg);
  font: 500 14px / 1 var(--f-mono);
  letter-spacing: 0.04em;
  appearance: none;
}
.field::placeholder {
  color: var(--fg2);
}
.field:hover {
  border-color: var(--fg2);
}
.field:focus-visible {
  outline: 2px solid var(--gate-focus);
  outline-offset: 2px;
}
.find {
  height: 44px;
  padding: 0 18px;
  border: 0;
  border-radius: 0;
  background: var(--fg);
  color: #18171d;
  font: 500 14px / 1 var(--f-sans);
}
.find:hover {
  background: #fff;
  color: #18171d;
}
.find:focus-visible,
.turn:focus-visible,
.glink:focus-visible {
  outline: 2px solid var(--gate-focus);
  outline-offset: 2px;
  box-shadow: none;
}
.state {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 120px;
  margin: 0;
  padding: 24px 12px;
  border-top: 1px solid var(--fg3);
  border-bottom: 1px solid var(--fg3);
  color: var(--fg2);
  font: 500 13px / 1.5 var(--f-mono);
}
.board {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  border-top: 1px solid var(--fg3);
  font: 500 14px / 1 var(--f-mono);
  font-variant-numeric: tabular-nums;
  text-align: left;
}
.board td,
.board th {
  height: 40px;
  padding: 0 8px;
  border-bottom: 1px solid rgba(247, 247, 245, 0.08);
  font-weight: 500;
  white-space: nowrap;
}
.rank {
  width: 4ch;
  color: var(--fg3);
}
.podium {
  color: var(--fg);
}
.emblem {
  width: 44px;
}
.emblem svg {
  display: block;
  width: 28px;
  height: 28px;
}
.mark {
  display: block;
  width: 28px;
}
.mark:focus-visible,
.who:focus-visible {
  outline: 2px solid var(--gate-focus);
  outline-offset: 2px;
}
.who {
  color: inherit;
  text-decoration: none;
}
.who:hover {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.name {
  max-width: 0;
  overflow: hidden;
  color: var(--fg);
  text-overflow: ellipsis;
}
.score {
  width: 1%;
  color: var(--fg);
  text-align: right;
}
.yours td,
.yours th {
  border-bottom-color: color-mix(in srgb, var(--acc) 50%, transparent);
  color: var(--fg);
}
.yours {
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--acc) 22%, transparent),
    color-mix(in srgb, var(--acc) 6%, transparent)
  );
}
.yours .rank {
  box-shadow: inset 3px 0 0 var(--acc);
  color: var(--acc);
}
.yours .score {
  color: var(--acc);
}
.you {
  margin-left: 10px;
  padding: 2px 6px;
  border: 1px solid var(--acc);
  color: var(--acc);
  font-size: 11px;
  letter-spacing: 0.16em;
}
.place {
  margin: 0 0 14px;
}
.pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 16px;
}
.turn {
  min-height: 44px;
  padding: 0 14px;
  border: 1px solid var(--fg3);
  border-radius: 0;
  background: rgba(15, 14, 19, 0.8);
  color: var(--fg);
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.08em;
}
.turn:hover {
  border-color: var(--fg2);
  background: rgba(15, 14, 19, 0.8);
  color: var(--fg);
}
.turn[disabled] {
  border-color: rgba(247, 247, 245, 0.08);
  background: none;
  color: var(--fg3);
}
.at {
  color: var(--fg2);
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.08em;
}
.foot {
  display: flex;
  justify-content: center;
  margin: 20px 0 0;
}
.glink {
  min-height: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  color: var(--fg2);
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.04em;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.glink:hover {
  background: none;
  color: var(--fg);
}
.failure {
  margin: 12px 0 0;
  color: var(--gl-text-color-danger);
  font: 400 13px / 1.5 var(--f-sans);
}
.spin {
  display: inline-grid;
  grid-template: 1fr 1fr / 1fr 1fr;
  width: 9px;
  height: 9px;
  text-decoration: none;
}
.spin span {
  background: var(--fg);
  animation: spin 0.8s steps(1) infinite;
}
.spin span:nth-child(2) {
  animation-delay: -0.6s;
}
.spin span:nth-child(3) {
  animation-delay: -0.2s;
}
.spin span:nth-child(4) {
  animation-delay: -0.4s;
}
@keyframes spin {
  0% {
    opacity: 1;
  }
  25% {
    opacity: 0;
  }
}
@media (pointer: coarse) {
  .glink {
    min-height: 44px;
  }
}
@media (max-width: 759px) {
  .board {
    font-size: 13px;
  }
  .board td,
  .board th {
    height: 44px;
    padding: 0 6px;
  }
  .emblem {
    width: 40px;
  }
  .you {
    margin-left: 6px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .spin span {
    animation: none;
  }
}
</style>
