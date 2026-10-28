<script setup lang="ts">
import { computed } from 'vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import { archetype as archetypeOf } from '../archetype';
import { imprintCells } from '../imprint';
import CardShare from './CardShare.vue';
import { cardArt } from './cardScene';
import FrameShell from './FrameShell.vue';
import { shownCopy, spoken } from './frameCopy';
import PartEyebrow from './PartEyebrow.vue';
import RoadCard from './RoadCard.vue';
import { cardFace, roadCard, YOUR_CARD_EYEBROW, type YourCardSources, yourCardCopy } from './yourCardFrame';

const props = defineProps<{
  username: string;
  avatarUrl: string | null;
  gitlabYear: string;
  figures: YourCardSources;
  progress: number;
}>();

const emit = defineEmits<{ replay: [keyboard: boolean] }>();

const copy = shownCopy(yourCardCopy());
const body = copy.body.map((clause) => clause.map((phrase) => (typeof phrase === 'string' ? phrase : phrase.text)));
const art = computed(() => cardArt(props.figures, imprintCells(props.figures.totalMergedMRs).count));
const face = computed(() => cardFace(props.figures, props.username));
const card = computed(() => roadCard(props.figures, props.username, props.gitlabYear));
const archetype = computed(() => archetypeOf(props.figures)?.key ?? null);
</script>

<template>
  <FrameShell side="right" class="gl-pb-13">
    <PartEyebrow :text="YOUR_CARD_EYEBROW" />
    <h2 class="frame-headline" :aria-label="spoken(copy.headline)">
      <template v-for="(phrase, index) in copy.headline" :key="index">
        <template v-if="typeof phrase === 'string'">{{ phrase }}</template>
        <span v-else :class="phrase.key ? 'text-(--orange)' : 'text-(--ink)'">{{ phrase.text }}</span>
      </template>
    </h2>
    <p v-for="(clause, index) in body" :key="index" class="frame-body max-w-[30ch] text-(--mute)">
      {{ clause.join('') }}
    </p>
    <CardShare class="gl-mt-7" :face="face" :art="art" :year="gitlabYear" :archetype="archetype">
      <RebasedButton category="tertiary" @click="emit('replay', $event.detail === 0)">
        Replay <span aria-hidden="true">↑</span>
      </RebasedButton>
    </CardShare>
    <template #aside>
      <div class="gl-flex gl-justify-center md:gl-col-start-7 md:gl-col-end-13 md:gl-row-start-1 md:gl-justify-end">
        <RoadCard :card="card" :year="gitlabYear" />
      </div>
    </template>
  </FrameShell>
</template>
