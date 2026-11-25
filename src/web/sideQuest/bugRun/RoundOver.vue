<script setup lang="ts">
import { computed } from 'vue';
import EnterBar from '../../components/EnterBar.vue';
import RebasedButton from '../../components/rebased/RebasedButton.vue';
import PanelCard from './PanelCard.vue';
import type { Context } from './titleCard';
import type { Ending } from './world';

const {
  context,
  endedBy,
  score,
  best,
  newBest,
  onTheBoard = false,
  leaderboard,
} = defineProps<{
  context: Context;
  endedBy: Ending | null;
  score: string;
  best: string;
  newBest: boolean;
  onTheBoard?: boolean;
  leaderboard: string | undefined;
}>();

const emit = defineEmits<{ again: []; 'how-to-play': []; leave: [] }>();

const ENDINGS: Readonly<Record<Ending, string>> = {
  crawler: 'A crawler got you',
  shooter: 'A shooter got you',
  beam: 'A beam got you',
};

const note = computed(() => {
  if (onTheBoard) return 'New best on the board';
  return newBest ? 'New best' : `Best ${best}`;
});
</script>

<template>
  <PanelCard :eyebrow="endedBy ? ENDINGS[endedBy] : ''" title="Round over">
    <span class="big">{{ score }}</span>
    <p class="note">{{ note }}</p>
    <EnterBar @click="emit('again')">Play again</EnterBar>
    <div v-if="context === 'play'" class="links">
      <RebasedButton class="glink" category="tertiary" @click="emit('leave')">Main menu</RebasedButton>
      <RebasedButton v-if="leaderboard" class="glink" category="tertiary" :href="leaderboard"
        >Leaderboard</RebasedButton
      >
    </div>
    <RebasedButton v-else class="glink" category="tertiary" @click="emit('how-to-play')">How to play</RebasedButton>
  </PanelCard>
</template>

<style scoped>
.big {
  font: 600 clamp(28px, 9cqh, 40px) / 1 var(--f-mono);
  letter-spacing: 0.02em;
  font-variant-numeric: tabular-nums;
}
.note {
  margin: 0;
  font: 500 13px / 1.6 var(--f-mono);
  color: var(--fg2);
}
.links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
}
</style>
