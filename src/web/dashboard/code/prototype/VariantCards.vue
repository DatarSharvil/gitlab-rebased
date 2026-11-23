<!-- PROTOTYPE for #573, variant A: today's cards, top N plus an Other card, and Show all. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import RebasedButton from '../../../components/rebased/RebasedButton.vue';
import RebasedCard from '../../../components/rebased/RebasedCard.vue';
import { formatNumber } from '../../../components/utils';
import { percentageOf } from '../../../figures/percentage';
import type { LanguageTally } from '../languageTally';
import { splitTop } from './diffStatsPrototype';

const props = defineProps<{ languages: LanguageTally[]; top: number }>();

const showAll = ref(false);
const split = computed(() => splitTop(props.languages, props.top));
const rows = computed(() =>
  showAll.value || !split.value.other ? props.languages : [...split.value.shown, split.value.other],
);
</script>

<template>
  <div>
    <div class="gl-flex gl-mb-5 gl-h-6 gl-rounded-full gl-overflow-hidden gl-bg-strong">
      <div
        v-for="language in rows"
        :key="language.name"
        class="gl-h-full"
        :style="{ backgroundColor: language.color, width: `${language.share}%` }"
        :title="`${language.name}: ${language.share.toFixed(1)}%`"
      ></div>
    </div>

    <div class="gl-grid gl-grid-cols-2 md:gl-grid-cols-3 gl-gap-3 sm:gl-gap-4">
      <RebasedCard v-for="language in rows" :key="language.name" variant="subtle" padding="compact">
        <div class="gl-flex gl-items-center gl-gap-3">
          <div class="gl-w-3 gl-h-3 gl-rounded-full gl-shrink-0" :style="{ backgroundColor: language.color }"></div>
          <h4 class="gl-heading-6 gl-mb-0 gl-truncate">{{ language.name }}</h4>
          <span class="gl-ml-auto gl-text-sm gl-leading-16 gl-text-subtle">{{ language.share.toFixed(1) }}%</span>
        </div>
        <p
          v-if="'languages' in language && Array.isArray(language.languages)"
          class="gl-mt-1 gl-mb-0 gl-text-sm gl-leading-16 gl-text-subtle"
        >
          {{ language.languages.length }} languages
        </p>
        <dl class="gl-mt-2 gl-mb-0 gl-space-y-1 gl-text-sm gl-leading-16">
          <div class="gl-flex gl-justify-between">
            <dt class="gl-text-subtle">Files</dt>
            <dd class="gl-font-semibold gl-text-strong">{{ language.files }}</dd>
          </div>
          <div class="gl-flex gl-justify-between">
            <dt class="gl-text-subtle">Lines</dt>
            <dd class="gl-font-semibold gl-text-strong">{{ formatNumber(language.lines) }}</dd>
          </div>
          <div class="gl-flex gl-justify-between">
            <dt class="gl-text-subtle">Added / deleted</dt>
            <dd class="gl-flex gl-gap-2 gl-font-semibold">
              <span class="gl-text-success">+{{ formatNumber(language.additions) }}</span>
              <span class="gl-text-danger">−{{ formatNumber(language.deletions) }}</span>
            </dd>
          </div>
          <div class="gl-flex gl-justify-between">
            <dt class="gl-text-subtle">Additions ratio</dt>
            <dd class="gl-font-semibold gl-text-strong">
              {{ percentageOf(language.additions, language.lines).toFixed(1) }}%
            </dd>
          </div>
        </dl>
      </RebasedCard>
    </div>

    <div v-if="split.other" class="gl-mt-4 gl-flex gl-justify-center">
      <RebasedButton category="tertiary" :aria-expanded="showAll" @click="showAll = !showAll">
        {{ showAll ? `Show top ${top}` : `Show all ${languages.length} languages` }}
      </RebasedButton>
    </div>
  </div>
</template>
