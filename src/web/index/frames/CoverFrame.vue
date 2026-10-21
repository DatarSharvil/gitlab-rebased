<script setup lang="ts">
import { computed } from 'vue';
import type { z } from 'zod';
import type { userInfoSchema } from '~/cli/user_info/user_schema';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import RebasedAvatar from '../../components/rebased/RebasedAvatar.vue';
import RebasedIcon from '../../components/rebased/RebasedIcon.vue';
import { entered } from './frameProgress';
import { FRAME_STAGE } from './frameStage';

const { userInfo, gitlabYear, progress } = defineProps<{
  userInfo: z.infer<typeof userInfoSchema>;
  gitlabYear: string;
  progress: number;
}>();

const reducedMotion = useReducedMotion();

// The cue fades out as the reader starts scrolling, gone by 0.3; under reduced motion it stays.
const cue = computed(() => ({ opacity: reducedMotion.value ? 1 : 1 - entered(progress) }));
</script>

<template>
  <div :class="['gl-flex gl-flex-col gl-items-center gl-justify-center gl-text-center', FRAME_STAGE]">
    <h1
      class="gl-flex gl-flex-col gl-items-center gl-gap-2 gl-text-[3rem] gl-leading-1 md:gl-text-[4.5rem] md:gl-leading-1 gl-font-bold gl-tracking-tight gl-text-default"
    >
      <span>GitLab</span>

      <span class="gl-flex gl-flex-wrap gl-items-center gl-justify-center gl-gap-x-3 gl-gap-y-2 md:gl-gap-x-5">
        <span>Rebased</span>

        <span class="gl-tabular-nums">{{ gitlabYear }}</span>
      </span>
    </h1>

    <div class="gl-mt-5 gl-w-15 gl-h-2 gl-rounded-full bg-(--gl-border-color-strong) gl-mx-auto"></div>

    <div class="gl-mt-7 gl-flex gl-max-w-full gl-items-center gl-gap-4">
      <img
        v-if="userInfo.avatarUrl"
        :src="userInfo.avatarUrl"
        :alt="userInfo.name"
        width="64"
        height="64"
        fetchpriority="high"
        decoding="async"
        class="gl-w-11 gl-h-11 gl-shrink-0 gl-rounded-full gl-border-4 gl-border-default"
      />
      <RebasedAvatar v-else class="gl-shrink-0" :entity-name="userInfo.username" :size="64" />
      <div class="gl-min-w-0 gl-text-left">
        <p class="gl-text-default gl-font-bold gl-text-size-h2 gl-leading-28 gl-wrap-break-word gl-mb-0">
          {{ userInfo.name }}
        </p>
        <p class="gl-text-subtle gl-wrap-break-word gl-mb-0">@{{ userInfo.username }}</p>
      </div>
    </div>

    <p class="gl-mt-7 gl-mb-0 gl-flex gl-items-center gl-gap-2 gl-text-subtle gl-text-base gl-leading-20" :style="cue">
      Scroll
      <RebasedIcon name="chevron-down" />
    </p>
  </div>
</template>
