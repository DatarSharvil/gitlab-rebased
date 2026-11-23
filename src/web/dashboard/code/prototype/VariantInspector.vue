<!-- PROTOTYPE for #573, variant C: a clickable bar and legend chips, with one detail panel for the chosen language. -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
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

const chosenName = ref<string>();
watch(
  () => props.languages,
  () => {
    chosenName.value = undefined;
  },
);
const chosen = computed(() => rows.value.find(({ name }) => name === chosenName.value) ?? rows.value[0]);
const inOther = computed(() =>
  chosen.value && chosen.value === split.value.other ? split.value.other.languages : undefined,
);
</script>

<template>
  <div>
    <div class="gl-flex gl-mb-4 gl-h-7 gl-rounded-lg gl-overflow-hidden gl-bg-strong gl-gap-px">
      <button
        v-for="language in rows"
        :key="language.name"
        type="button"
        class="gl-h-full gl-transition-opacity gl-cursor-pointer"
        :class="chosen?.name === language.name ? 'gl-opacity-10' : 'gl-opacity-6 hover:gl-opacity-9'"
        :style="{ backgroundColor: language.color, width: `${language.share}%` }"
        :aria-label="`${language.name}: ${language.share.toFixed(1)}%`"
        :aria-pressed="chosen?.name === language.name"
        @click="chosenName = language.name"
      ></button>
    </div>

    <ul class="gl-flex gl-flex-wrap gl-gap-2 gl-mb-5 gl-p-0 gl-list-none">
      <li v-for="language in rows" :key="language.name">
        <button
          type="button"
          class="gl-flex gl-items-center gl-gap-2 gl-rounded-full gl-px-3 gl-py-1 gl-text-sm gl-leading-16 gl-border-1 gl-border-default"
          :class="chosen?.name === language.name ? 'gl-bg-strong gl-text-strong gl-font-semibold' : 'gl-text-default'"
          :aria-pressed="chosen?.name === language.name"
          @click="chosenName = language.name"
        >
          <span class="gl-w-3 gl-h-3 gl-rounded-full" :style="{ backgroundColor: language.color }"></span>
          {{ language.name }}
          <span class="gl-text-subtle">{{ language.share.toFixed(1) }}%</span>
        </button>
      </li>
      <li v-if="split.other">
        <button
          type="button"
          class="gl-rounded-full gl-px-3 gl-py-1 gl-text-sm gl-leading-16 gl-text-link gl-font-semibold"
          :aria-expanded="showAll"
          @click="showAll = !showAll"
        >
          {{ showAll ? `Top ${top} only` : `All ${languages.length}` }}
        </button>
      </li>
    </ul>

    <RebasedCard v-if="chosen" variant="subtle" padding="compact">
      <div class="gl-flex gl-items-baseline gl-gap-3 gl-mb-3">
        <span class="gl-w-3 gl-h-3 gl-rounded-full" :style="{ backgroundColor: chosen.color }"></span>
        <h4 class="gl-heading-5 gl-mb-0">{{ chosen.name }}</h4>
        <span class="gl-text-sm gl-text-subtle">{{ chosen.share.toFixed(1) }}% of changed files</span>
      </div>
      <dl class="gl-grid gl-grid-cols-2 sm:gl-grid-cols-4 gl-gap-4 gl-mb-0">
        <div>
          <dt class="gl-text-sm gl-text-subtle">Files</dt>
          <dd class="gl-heading-4 gl-mb-0">{{ chosen.files }}</dd>
        </div>
        <div>
          <dt class="gl-text-sm gl-text-subtle">Lines</dt>
          <dd class="gl-heading-4 gl-mb-0">{{ formatNumber(chosen.lines) }}</dd>
        </div>
        <div>
          <dt class="gl-text-sm gl-text-subtle">Added / deleted</dt>
          <dd class="gl-heading-4 gl-mb-0 gl-flex gl-gap-2">
            <span class="gl-text-success">+{{ formatNumber(chosen.additions) }}</span>
            <span class="gl-text-danger">−{{ formatNumber(chosen.deletions) }}</span>
          </dd>
        </div>
        <div>
          <dt class="gl-text-sm gl-text-subtle">Additions ratio</dt>
          <dd class="gl-heading-4 gl-mb-0">{{ percentageOf(chosen.additions, chosen.lines).toFixed(1) }}%</dd>
        </div>
      </dl>
      <p v-if="inOther" class="gl-mt-3 gl-mb-0 gl-text-sm gl-leading-16 gl-text-subtle">
        {{ inOther.length }} languages: {{ inOther.map(({ name }) => name).join(', ') }}
      </p>
    </RebasedCard>
  </div>
</template>
