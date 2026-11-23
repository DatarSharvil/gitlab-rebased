<script setup lang="ts">
import { ref, useTemplateRef } from 'vue';
import { untilOf, yearUntil } from '~/shared/years';
import { measure } from '~/web/components/measure';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import '~/web/index/startMenu.css';
import { cursorAfter } from '~/web/index/startMenu';
import { failureIn } from '../authorising/authorisation';
import { takeDownYourYear, type YearHeld } from '../serving/yourYears';

interface Props {
  years: readonly YearHeld[];
}

defineProps<Props>();

const emit = defineEmits<{ takenDown: [year: string] }>();

const confirming = ref<string>();

const takingDown = ref(false);

const failure = ref<string>();

const at = ref(0);

const menu = useTemplateRef<HTMLElement>('menu');

const moved = (event: KeyboardEvent): void => {
  const rows = [...(menu.value?.querySelectorAll<HTMLElement>('[data-item]') ?? [])];
  const to = cursorAfter(event.key, at.value, rows.length);

  if (to === undefined) return;
  event.preventDefault();
  at.value = to;
  rows[to]?.focus();
};

const takeDown = async (year: string): Promise<void> => {
  failure.value = undefined;
  takingDown.value = true;
  try {
    await takeDownYourYear(year);
    measure('page_takedown', {});
    at.value = 0;
    emit('takenDown', year);
  } catch (cause) {
    failure.value = failureIn(cause);
  } finally {
    confirming.value = undefined;
    takingDown.value = false;
  }
};
</script>

<template>
  <div class="gl-mt-5">
    <nav ref="menu" class="gmenu yours" aria-label="Your years" @keydown="moved">
      <h2 class="gmenu-sub">Your years</h2>
      <ol class="gmenu-list">
        <li v-for="(held, index) of years" :key="held.year" class="row">
          <RebasedButton
            data-item
            :href="held.at"
            :aria-label="`Open ${yearUntil(held)}`"
            category="tertiary"
            :class="['gmenu-item', 'gmenu-row', 'open', { on: index === at }]"
            :tabindex="index === at ? 0 : -1"
            @focus="at = index"
            @mousemove="at = index"
          >
            <span class="label"
              >{{ held.year }}<span v-if="untilOf(held)" class="until">· {{ untilOf(held) }}</span></span
            >
          </RebasedButton>
          <span v-if="confirming === held.year" class="confirm">
            Delete {{ held.year }}?
            <RebasedButton variant="danger" size="small" :disabled="takingDown" @click="takeDown(held.year)">
              Yes
            </RebasedButton>
            <RebasedButton category="tertiary" size="small" :disabled="takingDown" @click="confirming = undefined">
              No
            </RebasedButton>
          </span>
          <RebasedButton
            v-else
            category="tertiary"
            icon="remove"
            :aria-label="`Delete my ${held.year}`"
            :title="`Delete my ${held.year}`"
            @click="confirming = held.year"
          />
        </li>
      </ol>
    </nav>
    <p v-if="failure" class="gl-mt-3 gl-text-sm gl-leading-16 gl-text-danger">{{ failure }}</p>
  </div>
</template>

<style scoped>
.yours {
  width: 100%;
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 8px;
}
.open {
  flex: 1 1 0;
  width: auto;
  min-width: 6.5em;
}
.label {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
}
.until {
  color: var(--fg3);
  white-space: nowrap;
}
.open.on .until {
  color: var(--fg2);
}
.confirm {
  display: flex;
  margin-left: auto;
  align-items: center;
  gap: 8px;
  color: var(--fg2);
  font: 500 12px / 1 var(--f-mono);
  white-space: nowrap;
}
</style>
