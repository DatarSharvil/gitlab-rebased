<script setup lang="ts">
import { shallowRef, watchEffect } from 'vue';
import monoRegularUrl from '../../assets/fonts/GitLabMono-Regular.ttf?url';
import sansRegularUrl from '../../assets/fonts/GitLabSans-Regular.ttf?url';
import sansSemiBoldUrl from '../../assets/fonts/GitLabSans-SemiBold.ttf?url';
import type { ShareCardFigures } from '../../figures/shareCard';
import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, type ShareCardAssets, shareCardSvg } from './shareCard';

const { figures, width = SHARE_CARD_WIDTH } = defineProps<{ figures: ShareCardFigures; width?: number }>();

const bytes = (url: string) => fetch(url).then((response) => response.arrayBuffer());

const assets: Promise<ShareCardAssets> = Promise.all([
  bytes(sansRegularUrl),
  bytes(sansSemiBoldUrl),
  bytes(monoRegularUrl),
]).then(([sansRegular, sansSemiBold, monoRegular]) => ({
  sansRegular,
  sansSemiBold,
  monoRegular,
}));

const src = shallowRef<string>();

watchEffect(async () => {
  const svg = await shareCardSvg(figures, await assets);
  src.value = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
});
</script>

<template>
  <img
    v-if="src"
    :src="src"
    :width="width"
    :height="Math.round((width * SHARE_CARD_HEIGHT) / SHARE_CARD_WIDTH)"
    :alt="`GitLab Rebased ${figures.year} for ${figures.face.handle}. ${figures.art.label}`"
  />
</template>
