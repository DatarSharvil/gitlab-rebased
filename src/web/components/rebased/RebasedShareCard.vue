<script setup lang="ts">
import { shallowRef, watchEffect } from 'vue';
import monoMediumUrl from '../../assets/fonts/GitLabMono-Medium.ttf?url';
import monoRegularUrl from '../../assets/fonts/GitLabMono-Regular.ttf?url';
import sansMediumUrl from '../../assets/fonts/GitLabSans-Medium.ttf?url';
import sansRegularUrl from '../../assets/fonts/GitLabSans-Regular.ttf?url';
import sansSemiBoldUrl from '../../assets/fonts/GitLabSans-SemiBold.ttf?url';
import type { ShareCardFigures } from '../../figures/shareCard';
import { cardLabel } from '../../index/game/end/cardDrawing';
import { FIRST_PICKS } from '../../index/game/end/endCard';
import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, type ShareCardAssets, shareCardSvg } from './shareCard';

const { figures, width = SHARE_CARD_WIDTH } = defineProps<{ figures: ShareCardFigures; width?: number }>();

const bytes = (url: string) => fetch(url).then((response) => response.arrayBuffer());

const assets: Promise<ShareCardAssets> = Promise.all(
  [sansRegularUrl, sansMediumUrl, sansSemiBoldUrl, monoRegularUrl, monoMediumUrl].map(bytes),
).then(([sansRegular, sansMedium, sansSemiBold, monoRegular, monoMedium]) => ({
  sansRegular: sansRegular as ArrayBuffer,
  sansMedium: sansMedium as ArrayBuffer,
  sansSemiBold: sansSemiBold as ArrayBuffer,
  monoRegular: monoRegular as ArrayBuffer,
  monoMedium: monoMedium as ArrayBuffer,
}));

const src = shallowRef<string>();

watchEffect(async () => {
  const svg = shareCardSvg(figures, await assets);
  src.value = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
});
</script>

<template>
  <img
    v-if="src"
    :src="src"
    :width="width"
    :height="Math.round((width * SHARE_CARD_HEIGHT) / SHARE_CARD_WIDTH)"
    :alt="`GitLab Rebased ${figures.year}: ${cardLabel(figures.card, FIRST_PICKS)}`"
  />
</template>
