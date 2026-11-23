<!-- PROTOTYPE for #573, variant D (B revised): every language in the bar and the table; the table scrolls past about ten rows. -->
<script setup lang="ts">
import { computed } from 'vue';
import { formatNumber } from '../../../components/utils';
import { percentageOf } from '../../../figures/percentage';
import type { LanguageTally } from '../languageTally';

const props = defineProps<{ languages: LanguageTally[] }>();

const widest = computed(() => Math.max(...props.languages.map(({ share }) => share)));
</script>

<template>
  <div class="@container">
    <div class="gl-flex gl-mb-5 gl-h-3 gl-rounded-full gl-overflow-hidden gl-bg-strong">
      <div
        v-for="language in languages"
        :key="language.name"
        class="gl-h-full"
        :style="{ backgroundColor: language.color, width: `${language.share}%` }"
        :title="`${language.name}: ${language.share.toFixed(1)}%`"
      ></div>
    </div>

    <div class="gl-overflow-y-auto" style="max-height: 17.5rem" tabindex="0">
      <table class="gl-w-full gl-text-sm gl-leading-16 gl-tabular-nums">
        <thead class="gl-sticky gl-top-0 gl-bg-default gl-z-1">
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
          <tr v-for="language in languages" :key="language.name" class="border-t border-(--gl-border-color-subtle)">
            <td class="gl-py-2 gl-pr-3">
              <span class="gl-flex gl-items-center gl-gap-2 gl-min-w-0">
                <span class="gl-w-3 gl-h-3 gl-rounded-full gl-shrink-0" :style="{ backgroundColor: language.color }"></span>
                <span class="gl-truncate gl-font-semibold gl-text-strong">{{ language.name }}</span>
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
            <td class="gl-py-2 gl-pl-3 gl-text-right gl-hidden @min-[24rem]:gl-table-cell">
              {{ formatNumber(language.lines) }}
            </td>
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
    </div>
  </div>
</template>
