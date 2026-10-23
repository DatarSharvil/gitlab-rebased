<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { archetype as archetypeOf } from '../archetype';
import { stageCells } from '../stage';
import CardShare from './CardShare.vue';
import CardStatPicker from './CardStatPicker.vue';
import { cardArt } from './cardScene';
import { loadPick, pickedOf, savePick, togglePick } from './cardStatPick';
import FrameShell from './FrameShell.vue';
import ImprintCard from './ImprintCard.vue';
import {
  type CardStatId,
  cardFace,
  cardStats,
  YOUR_CARD_EYEBROW,
  type YourCardSources,
  yourCardCopy,
} from './yourCardFrame';
import { cardKey } from './yourCardStage';

const props = defineProps<{
  username: string;
  avatarUrl: string | null;
  gitlabYear: string;
  figures: YourCardSources;
  progress: number;
}>();

const browserStorage = () => window.localStorage;
const stored = ref<CardStatId[] | null>(null);
onMounted(() => {
  stored.value = loadPick(browserStorage);
});

const copy = yourCardCopy();
const body = copy.body.map((clause) => clause.join('')).join(' ');
const cells = computed(() => stageCells(props.figures.totalMergedMRs));
const art = computed(() => cardArt(props.figures, cells.value.count));
const offered = computed(() => cardStats(props.figures));
const picked = computed(() => pickedOf(offered.value, stored.value));
const face = computed(() => cardFace(props.figures, props.username, picked.value));
const toggle = (id: CardStatId) => {
  stored.value = togglePick(picked.value, id);
  savePick(browserStorage, stored.value);
};
const key = computed(() => cardKey(cells.value, art.value.ringShown));
const archetype = computed(() => archetypeOf(props.figures)?.key ?? null);
</script>

<template>
  <FrameShell side="right" class="gl-pb-13">
    <p class="gl-mb-5 gl-font-monospace gl-text-200 tracking-[.18em] text-(--mute)">{{ YOUR_CARD_EYEBROW }}</p>
    <h2 class="frame-headline">{{ copy.headline }}</h2>
    <p class="frame-body max-w-[30ch] text-(--mute)">{{ body }}</p>
    <CardShare class="gl-mt-7" :face="face" :art="art" :year="gitlabYear" :archetype="archetype" />
    <template #aside>
      <div class="gl-flex gl-justify-center md:gl-col-start-7 md:gl-col-end-13 md:gl-row-start-1 md:gl-justify-end">
        <div class="gl-w-full max-w-[440px]">
          <figure>
            <ImprintCard :art="art" :face="face" :year="gitlabYear" :avatar-url="avatarUrl" />
            <figcaption v-if="key.length" class="gl-mt-5 gl-font-monospace text-[11px] leading-[1.6] text-(--mute)">
              <span v-for="line in key" :key="line" class="gl-block">{{ line }}</span>
            </figcaption>
          </figure>
          <CardStatPicker :offered="offered" :picked="picked" @toggle="toggle" />
        </div>
      </div>
    </template>
  </FrameShell>
</template>
