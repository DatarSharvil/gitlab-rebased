<script setup lang="ts">
// PROTOTYPE, not for main. Question: should the start screen read like a video game's title screen,
// with Start game, Level select, the card and the dashboard as one list from top to bottom?
// Three variants of StartScreen.vue on the real run over Boot, switchable with ?variant=A|B|C, and
// ?variant=today for what main ships. Placeholder styling: Adam owns placement and visuals.
import { computed, ref } from 'vue';
import PrototypeSwitcher from '../components/PrototypeSwitcher.prototype.vue';
import type { Invitation } from './invitation';
import StartScreen from './StartScreen.vue';
import StartScreenA from './StartScreenA.prototype.vue';
import StartScreenB from './StartScreenB.prototype.vue';
import StartScreenC from './StartScreenC.prototype.vue';
import type { StoryLevel } from './storyLevels';

const props = defineProps<{
  levels: readonly StoryLevel[];
  dashboardHref: string;
  whoseYear: string;
  invitation?: Invitation;
}>();

const emit = defineEmits<{ play: []; card: []; level: [index: number] }>();

const VARIANTS = [
  { key: 'A', name: 'Arcade title', component: StartScreenA },
  { key: 'B', name: 'Console side menu', component: StartScreenB },
  { key: 'C', name: 'Press start', component: StartScreenC },
  { key: 'today', name: 'What main ships', component: StartScreen },
] as const;

const asked = new URLSearchParams(window.location.search).get('variant');
const variant = ref(VARIANTS.find(({ key }) => key === asked)?.key ?? 'A');
const current = computed(() => VARIANTS.find(({ key }) => key === variant.value) ?? VARIANTS[0]);
const dev = import.meta.env.DEV;
</script>

<template>
  <component
    :is="current.component"
    :key="current.key"
    v-bind="props"
    @play="emit('play')"
    @card="emit('card')"
    @level="(index: number) => emit('level', index)"
  />
  <PrototypeSwitcher
    v-if="dev"
    :variants="VARIANTS"
    :current="variant"
    @pick="(key: string) => (variant = VARIANTS.find((each) => each.key === key)?.key ?? 'A')"
  />
</template>
