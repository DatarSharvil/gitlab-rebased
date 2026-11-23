<script setup lang="ts">
// PROTOTYPE, not for main. Question: should the start screen read like a video game's title screen,
// one menu from top to bottom? Round 2 keeps variant A only, against ?variant=today for what main
// ships. The bar's toggle fakes whether the owner has finished the run once. Placeholder styling:
// Adam owns placement and visuals.
import { computed, ref } from 'vue';
import PrototypeSwitcher from '../components/PrototypeSwitcher.prototype.vue';
import type { Invitation } from './invitation';
import StartScreen from './StartScreen.vue';
import StartScreenA from './StartScreenA.prototype.vue';
import { forgetFinished, hasFinished, markFinished } from './startMenu.prototype';
import type { StoryLevel } from './storyLevels';

const props = defineProps<{
  levels: readonly StoryLevel[];
  dashboardHref: string;
  whoseYear: string;
  year: string;
  username: string;
  finishedKey: string;
  invitation?: Invitation;
  paused?: boolean;
}>();

const emit = defineEmits<{ play: []; card: []; level: [index: number]; resume: [] }>();

const VARIANTS = [
  { key: 'A', name: 'Arcade title', component: StartScreenA },
  { key: 'today', name: 'What main ships', component: StartScreen },
] as const;

const asked = new URLSearchParams(window.location.search).get('variant');
const variant = ref(VARIANTS.find(({ key }) => key === asked)?.key ?? 'A');
const current = computed(() => VARIANTS.find(({ key }) => key === variant.value) ?? VARIANTS[0]);
const finished = ref(hasFinished(props.finishedKey));
const dev = import.meta.env.DEV;

const toggleFinished = () => {
  if (finished.value) forgetFinished(props.finishedKey);
  else markFinished(props.finishedKey);
  finished.value = !finished.value;
};
</script>

<template>
  <component
    :is="current.component"
    :key="`${current.key}-${finished}`"
    v-bind="props"
    :finished="finished"
    @play="emit('play')"
    @card="emit('card')"
    @level="(index: number) => emit('level', index)"
    @resume="emit('resume')"
  />
  <PrototypeSwitcher
    v-if="dev"
    :variants="VARIANTS"
    :current="variant"
    @pick="(key: string) => (variant = VARIANTS.find((each) => each.key === key)?.key ?? 'A')"
  >
    <button type="button" class="toggle" @click="toggleFinished">
      {{ invitation ? 'Visitor' : finished ? 'Owner, finished once' : 'Owner, first visit' }}
    </button>
  </PrototypeSwitcher>
</template>

<style scoped>
.toggle {
  width: auto !important;
  padding: 0 12px;
  font-size: 12px !important;
  font-weight: 600 !important;
}
</style>
