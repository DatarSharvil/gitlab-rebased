<script setup lang="ts">
import RebasedIcon from '~/web/components/rebased/RebasedIcon.vue';
import { coverStage } from '~/web/index/frames/coverStage';
import FrameShell from '~/web/index/frames/FrameShell.vue';
import StoryEyebrow from '~/web/index/frames/StoryEyebrow.vue';
import StoryCanvas from '~/web/index/StoryCanvas.vue';
import { stageCells } from '~/web/index/stage';

const STAGES = [coverStage(stageCells(0))];

const year = new Date().getUTCFullYear();
</script>

<template>
  <FrameShell
    class="gl-flex gl-min-h-svh gl-items-start overflow-x-clip gl-pt-18 gl-pb-12 md:gl-items-end md:pt-[112px] md:gl-pb-13"
  >
    <div aria-hidden="true" class="forced-colors:gl-hidden">
      <StoryCanvas :stages="STAGES" :frame="0" :progress="0" />
    </div>
    <StoryEyebrow />
    <p
      class="gl-absolute top-[72px] left-[24px] gl-z-1 gl-flex gl-items-center gap-[6px] text-[22px] gl-font-semibold tracking-[-.02em] md:top-[28px] md:left-[80px] md:text-[26px]"
    >
      <RebasedIcon name="tanuki" :size="24" />
      GitLab
    </p>

    <div class="gl-relative gl-z-1 gl-w-full gl-min-w-0 md:max-w-[min(72vw,900px)]">
      <h1
        class="ml-[-.07em] gl-font-semibold leading-[.84] tracking-[-.06em] text-[clamp(68px,min(22vw,27svh),150px)] md:text-[clamp(64px,min(17vw,27svh),280px)]"
      >
        <span class="gl-block">Rebased</span>{{ ' ' }}<span class="gl-block">{{ year }}</span>
      </h1>
      <div class="[&_p]:[text-shadow:0_0_16px_rgba(19,18,25,.85),0_2px_28px_rgba(19,18,25,.7)]">
        <slot />
      </div>
    </div>
  </FrameShell>
</template>
