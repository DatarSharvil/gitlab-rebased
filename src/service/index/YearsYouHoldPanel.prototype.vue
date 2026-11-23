<script setup lang="ts">
// PROTOTYPE, throwaway, on prototype/year-menu only: your years on / drawn as the start screen's Year select.
import { ref, useTemplateRef } from 'vue';
import { untilOf } from '~/shared/years';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import { cursorAfter } from '~/web/index/startMenu';
import { takeDownYourYear, type YearHeld } from '../serving/yourYears';

const { years } = defineProps<{ years: readonly YearHeld[] }>();

const emit = defineEmits<{ takenDown: [year: string] }>();

const at = ref(0);
const confirming = ref<string>();
const list = useTemplateRef<HTMLElement>('list');

const items = () => [...(list.value?.querySelectorAll<HTMLElement>('[data-item]') ?? [])];

const focusAt = (index: number) => {
  at.value = index;
  items()[index]?.focus({ preventScroll: true });
};

const moved = (event: KeyboardEvent) => {
  const to = cursorAfter(event.key, at.value, items().length);
  if (to === undefined) return;
  event.preventDefault();
  focusAt(to);
};

const takeDown = async (year: string) => {
  await takeDownYourYear(year);
  confirming.value = undefined;
  emit('takenDown', year);
};
</script>

<template>
  <nav ref="list" class="panel" aria-label="Your years" @keydown="moved">
    <h2 class="sub">Your years</h2>
    <ol class="years">
      <li v-for="(held, index) in years" :key="held.year" class="row">
        <a
          data-item
          :href="held.at"
          :class="['item', { on: index === at }]"
          :tabindex="index === at ? 0 : -1"
          @focus="at = index"
          @mousemove="at = index"
        >
          {{ held.year }}<span v-if="untilOf(held)" class="until">· {{ untilOf(held) }}</span>
        </a>
        <span v-if="confirming === held.year" class="confirm">
          Delete {{ held.year }}?
          <button type="button" class="act danger" @click="takeDown(held.year)">Yes</button>
          <button type="button" class="act" @click="confirming = undefined">No</button>
        </span>
        <RebasedButton
          v-else
          category="tertiary"
          size="small"
          icon="remove"
          class="bin"
          :aria-label="`Delete my ${held.year}`"
          :title="`Delete my ${held.year}`"
          @click="confirming = held.year"
        />
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.panel {
  margin-top: 20px;
  padding: 18px 0;
  background: #050408;
  font-family: var(--f-mono);
}
.sub {
  margin: 0 0 10px;
  color: var(--acc);
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.16em;
  text-align: center;
}
.years {
  margin: 0 24px;
  padding: 0;
  border-top: 1px solid var(--fg3);
  list-style: none;
}
.row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.item {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  min-height: 38px;
  padding: 6px 8px;
  color: var(--fg2);
  font: 500 15px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  text-decoration: none;
}
.item::before {
  content: "▶" / "";
  color: var(--acc);
  font-size: 13px;
  visibility: hidden;
}
.item.on,
.item:hover,
.item:focus-visible {
  color: var(--fg);
  outline: none;
}
.item.on::before {
  visibility: visible;
  animation: blink 1s steps(1, end) infinite;
}
.until {
  color: var(--fg3);
  white-space: nowrap;
}
.item.on .until {
  color: var(--fg2);
}
.bin {
  color: var(--fg3);
  background: none;
  border: 0;
}
.bin:hover {
  color: var(--fg);
  background: none;
}
.confirm {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--fg2);
  font: 500 12px / 1 var(--f-mono);
  white-space: nowrap;
}
.act {
  padding: 4px 8px;
  border: 1px solid var(--fg3);
  background: none;
  color: var(--fg);
  font: inherit;
  cursor: pointer;
}
.act.danger {
  border-color: #ec5941;
  color: #ec5941;
}
@keyframes blink {
  50% {
    opacity: 0;
  }
}
@media (pointer: coarse) {
  .item {
    min-height: 48px;
  }
}
</style>
