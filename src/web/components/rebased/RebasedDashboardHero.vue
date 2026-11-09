<script setup lang="ts">
import { computed } from 'vue';
import type { ShareCardSources } from '../../figures/shareCard';
import { builderTypeCopy } from '../../index/archetypeCopy';
import { shownCopy, spoken } from '../../index/phrases';
import { storyFigures } from '../../index/storyFigures';
import { storyYear } from '../../index/storyYear';
import ArchetypeEmblem from '../readerCard/ArchetypeEmblem.vue';
import { CARD, readerCard, TANUKI_PATH, TANUKI_VIEW } from '../readerCard/readerCard';

const {
  userInfo,
  capabilities,
  story,
  gitlabYear,
  asOf = undefined,
} = defineProps<ShareCardSources & { gitlabYear: string; asOf?: Date }>();

const figures = computed(() =>
  storyFigures(
    storyYear({ ...story, username: userInfo.username, joinedAt: userInfo.joinedAt }, gitlabYear, capabilities, asOf),
  ),
);
const tanukiView = `${TANUKI_VIEW.x} ${TANUKI_VIEW.y} ${TANUKI_VIEW.width} ${TANUKI_VIEW.height}`;

const card = computed(() => readerCard(figures.value, userInfo.username));
const copy = computed(() => shownCopy(builderTypeCopy(figures.value)));
</script>

<template>
  <section class="gl-grid gl-grid-cols-1 gl-items-center gl-gap-7 gl-py-9 md:gl-grid-cols-2">
    <ArchetypeEmblem
      v-if="card.archetype"
      :archetype="card.archetype"
      class="gl-mx-auto gl-block gl-w-full gl-max-w-62"
    />
    <svg
      v-else
      aria-hidden="true"
      :viewBox="tanukiView"
      class="gl-mx-auto gl-block gl-w-1/2 gl-max-w-26 gl-text-strong"
    >
      <path fill="currentColor" :fill-opacity="CARD.art.faint" :d="TANUKI_PATH" />
    </svg>
    <div>
      <h1 class="archetype-headline gl-text-strong" :aria-label="spoken(copy.headline)">
        <template v-for="(phrase, index) in copy.headline" :key="index">
          <template v-if="typeof phrase === 'string'">{{ phrase }}</template>
          <span v-else :class="{ 'gl-text-brand-orange-02p': phrase.key }">{{ phrase.text }}</span>
        </template>
      </h1>
      <p
        v-for="(clause, index) in copy.body"
        :key="index"
        :class="['archetype-body gl-mb-4 max-w-[36ch]', index ? 'gl-text-strong' : 'gl-text-subtle']"
      >
        {{ spoken(clause) }}
      </p>
      <dl v-if="card.stats.length" class="gl-mt-6 gl-mb-0 gl-grid gl-grid-cols-2 gl-gap-5 sm:gl-grid-cols-3">
        <div v-for="stat in card.stats" :key="stat.label" class="gl-flex gl-flex-col-reverse">
          <dt class="gl-font-monospace gl-text-sm gl-font-normal gl-text-subtle">{{ stat.label }}</dt>
          <dd class="gl-m-0 gl-text-size-h-display gl-leading-36 gl-font-semibold gl-text-strong gl-tabular-nums">
            {{ stat.value }}
          </dd>
        </div>
      </dl>
    </div>
  </section>
</template>
