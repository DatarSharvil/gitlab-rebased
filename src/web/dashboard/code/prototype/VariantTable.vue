<!-- PROTOTYPE for #573, variant B: a compact table with a bar in each row; columns drop as the card narrows. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import RebasedButton from '../../../components/rebased/RebasedButton.vue';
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
const widest = computed(() => Math.max(...rows.value.map(({ share }) => share)));
const isOther = (language: LanguageTally) => language === split.value.other;
</script>

<template>
  <div class="@container">
    <div class="gl-flex gl-mb-5 gl-h-3 gl-rounded-full gl-overflow-hidden gl-bg-strong">
      <div
        v-for="language in rows"
        :key="language.name"
        class="gl-h-full"
        :style="{ backgroundColor: language.color, width: `${language.share}%` }"
        :title="`${language.name}: ${language.share.toFixed(1)}%`"
      ></div>
    </div>

    <table class="gl-w-full gl-text-sm gl-leading-16 gl-tabular-nums">
      <thead>
        <tr class="gl-text-subtle gl-text-left">
          <th class="gl-font-normal gl-pb-2">Language</th>
          <th class="gl-font-normal gl-pb-2 gl-w-2/5">Share of files</th>
          <th class="gl-font-normal gl-pb-2 gl-text-right">Files</th>
          <th class="gl-font-normal gl-pb-2 gl-text-right gl-hidden @min-[24rem]:gl-table-cell">Lines</th>
          <th class="gl-font-normal gl-pb-2 gl-text-right gl-hidden @min-[28rem]:gl-table-cell">Added / deleted</th>
          <th class="gl-font-normal gl-pb-2 gl-text-right gl-hidden @min-[36rem]:gl-table-cell">Additions</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="language in rows" :key="language.name" class="border-t border-(--gl-border-color-subtle)">
          <td class="gl-py-2 gl-pr-3">
            <span class="gl-flex gl-items-center gl-gap-2 gl-min-w-0">
              <span class="gl-w-3 gl-h-3 gl-rounded-full gl-shrink-0" :style="{ backgroundColor: language.color }"></span>
              <span class="gl-truncate gl-font-semibold gl-text-strong">{{ language.name }}</span>
              <span v-if="isOther(language)" class="gl-text-subtle gl-whitespace-nowrap">
                {{ split.other?.languages.length }} languages
              </span>
            </span>
          </td>
          <td class="gl-py-2 gl-pr-3">
            <span class="gl-flex gl-items-center gl-gap-2">
              <span class="gl-h-3 gl-flex-1 gl-rounded-full gl-overflow-hidden">
                <span
                  class="gl-block gl-h-full gl-rounded-full"
                  :style="{ backgroundColor: language.color, width: `${(language.share / widest) * 100}%` }"
                ></span>
              </span>
              <span class="gl-w-9 gl-text-right gl-text-subtle">{{ language.share.toFixed(1) }}%</span>
            </span>
          </td>
          <td class="gl-py-2 gl-text-right gl-font-semibold gl-text-strong">{{ language.files }}</td>
          <td class="gl-py-2 gl-pl-3 gl-text-right gl-hidden @min-[24rem]:gl-table-cell">{{ formatNumber(language.lines) }}</td>
          <td class="gl-py-2 gl-pl-3 gl-text-right gl-hidden @min-[28rem]:gl-table-cell gl-whitespace-nowrap">
            <span class="gl-text-success">+{{ formatNumber(language.additions) }}</span>
            <span class="gl-text-danger gl-ml-2">−{{ formatNumber(language.deletions) }}</span>
          </td>
          <td class="gl-py-2 gl-pl-3 gl-text-right gl-hidden @min-[36rem]:gl-table-cell">
            {{ percentageOf(language.additions, language.lines).toFixed(0) }}%
          </td>
        </tr>
      </tbody>
    </table>

    <div v-if="split.other" class="gl-mt-3">
      <RebasedButton category="tertiary" size="small" :aria-expanded="showAll" @click="showAll = !showAll">
        {{ showAll ? `Show top ${top}` : `Show all ${languages.length} languages` }}
      </RebasedButton>
    </div>
  </div>
</template>
