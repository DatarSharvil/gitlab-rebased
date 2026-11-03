<script setup lang="ts">
import { computed } from 'vue';
import { measure } from '~/web/components/measure';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import { pageUrl } from '~/web/components/sitePages';
import CardEmblem from './CardEmblem.vue';
import CardShare from './CardShare.vue';
import FrameShell from './FrameShell.vue';
import { shownCopy, spoken } from './frameCopy';
import PartEyebrow from './PartEyebrow.vue';
import RoadCard from './RoadCard.vue';
import {
  builderTypes,
  CARD_INKS,
  roadCard,
  YOUR_CARD_EYEBROW,
  type YourCardSources,
  yourCardCopy,
} from './yourCardFrame';

const props = withDefaults(
  defineProps<{
    username: string;
    gitlabYear: string;
    figures: YourCardSources;
    progress: number;
    base?: string;
  }>(),
  { base: '' },
);

const emit = defineEmits<{ replay: [keyboard: boolean] }>();

const copy = shownCopy(yourCardCopy());
const card = computed(() => roadCard(props.figures, props.username));
const types = computed(() => builderTypes(card.value.archetype));
const dashboardUrl = computed(() => pageUrl(props.base, 'dashboard', window.location.href));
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
    <p v-for="(clause, index) in copy.body" :key="index" class="frame-body max-w-[36ch] text-(--mute)">
      {{ spoken(clause) }}
    </p>
    <CardShare class="gl-mt-7" :card="card" :year="gitlabYear">
      <RebasedButton
        category="tertiary"
        icon="dashboard"
        :href="dashboardUrl"
        @click="measure('dashboard_open', { content_type: 'dashboard' })"
      >
        Your dashboard
      </RebasedButton>
      <RebasedButton category="tertiary" @click="emit('replay', $event.detail === 0)">
        Replay <span aria-hidden="true">↑</span>
      </RebasedButton>
    </CardShare>
    <section class="gl-mt-6" aria-labelledby="builder-types">
      <h3 id="builder-types" class="gl-m-0 gl-mb-4 gl-font-monospace gl-text-sm gl-font-normal text-(--mute)">
        The six builder types
      </h3>
      <ul class="gl-m-0 gl-grid gl-list-none gl-grid-cols-3 gl-gap-4 gl-p-0 md:gl-grid-cols-6 md:gl-gap-3">
        <li v-for="type in types" :key="type.key" class="gl-min-w-0">
          <div
            :class="[
              'aspect-[1/0.82] gl-rounded-base gl-border-1 gl-border-solid',
              type.marked ? 'border-(--orange)' : 'border-transparent',
            ]"
            :style="{ background: CARD_INKS.art }"
          >
            <CardEmblem :archetype="type.key" class="gl-block gl-h-full gl-w-full" />
          </div>
          <p class="gl-m-0 gl-mt-2 gl-font-monospace gl-text-xs text-(--ink)">
            {{ type.title }}<span v-if="type.marked" class="text-(--orange)"> · you</span>
          </p>
          <p class="gl-m-0 gl-font-monospace gl-text-xs text-(--mute)">{{ type.trait }}</p>
        </li>
      </ul>
    </section>
    <template #aside>
      <div class="gl-flex gl-justify-center md:gl-col-start-7 md:gl-col-end-13 md:gl-row-start-1 md:gl-justify-end">
        <RoadCard :card="card" />
      </div>
    </template>
  </FrameShell>
</template>
