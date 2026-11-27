<script setup lang="ts">
import { computed } from 'vue';
import type { ShareCardSources } from '../../figures/shareCard';
import { shownCopy, spoken } from '../../index/phrases';
import { runPlan } from '../../index/runPlan';
import { storyFigures } from '../../index/storyFigures';
import { storyYear } from '../../index/storyYear';
import { ARCHETYPE_EMBLEM } from '../../layouts/sharedElements';
import ArchetypeEmblem from '../readerCard/ArchetypeEmblem.vue';
import { readerCard, readerCopy } from '../readerCard/readerCard';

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
const plan = computed(() => runPlan(figures.value, { reader: userInfo, gitlabYear }));
const card = computed(() => readerCard(figures.value, plan.value.archetype, userInfo.username));
const copy = computed(() => shownCopy(readerCopy(figures.value, plan.value)));
</script>

<template>
  <section class="gl-grid gl-grid-cols-1 gl-items-center gl-gap-7 gl-py-9 md:gl-grid-cols-2">
    <ArchetypeEmblem
      :archetype="card.archetype"
      class="gl-mx-auto gl-block gl-w-full gl-max-w-62"
      :style="{ viewTransitionName: ARCHETYPE_EMBLEM }"
    />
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
          <dt class="tile-label gl-mt-3 gl-text-subtle">{{ stat.label }}</dt>
          <dd class="tile-figure gl-m-0 gl-text-strong">
            {{ stat.value }}
          </dd>
        </div>
      </dl>
    </div>
  </section>
</template>
