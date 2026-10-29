<script setup lang="ts">
import { computed } from 'vue';
import RebasedIcon from '~/web/components/rebased/RebasedIcon.vue';
import { COVER_COLUMN } from '~/web/index/frames/coverFrame';
import { coverStage } from '~/web/index/frames/coverStage';
import FrameShell from '~/web/index/frames/FrameShell.vue';
import PartEyebrow from '~/web/index/frames/PartEyebrow.vue';
import { startStage } from '~/web/index/frames/startStage';
import { type Gathering, REST } from '~/web/index/meter';
import StoryCanvas from '~/web/index/StoryCanvas.vue';
import { hudOf } from './runShown';

const { gathering = REST, year = new Date().getUTCFullYear() } = defineProps<{
  gathering?: Gathering;
  year?: number;
}>();

const OPENING_FRAME = [coverStage(), startStage({ firstMergedOn: null, firstMergedTitle: null })];

const thisYear = new Date().getUTCFullYear();

const sentence = computed(() => {
  if (gathering.kind === 'queued') return ['Your ', ' is in the queue.'];
  if (gathering.kind === 'sets') return ['Gathering your ', '.'];
  if (gathering.kind === 'whole') return ['Your ', ' is gathered.'];
  return undefined;
});

const hud = computed(() => hudOf(gathering));
</script>

<template>
  <FrameShell side="right" :class="['gl-min-h-svh md:gl-content-end md:pb-[calc(36svh_+_3rem)]', COVER_COLUMN]">
    <div class="gl-relative gl-z-1">
      <div aria-live="polite">
        <h1 v-if="sentence" class="frame-headline">
          {{ sentence[0] }}<span class="text-(--orange)">{{ year }}</span>{{ sentence[1] }}
        </h1>
        <h1 v-else class="frame-headline">
          <span class="gl-block">Rebased</span>{{ ' ' }}<span class="gl-block text-(--orange)">{{ thisYear }}</span>
        </h1>
      </div>
      <slot />
    </div>
    <template #aside>
      <StoryCanvas :stages="OPENING_FRAME" :frame="0" :progress="0" :gathering="gathering" />
      <p
        class="gl-absolute gl-left-6 gl-top-7 gl-z-1 gl-flex gl-items-center gap-[6px] text-[22px] gl-font-semibold tracking-[-.02em] md:gl-left-12 md:gl-top-10 md:text-[26px]"
      >
        <RebasedIcon name="tanuki" :size="24" />
        GitLab
      </p>
      <PartEyebrow v-if="hud" :text="hud" />
    </template>
  </FrameShell>
</template>
