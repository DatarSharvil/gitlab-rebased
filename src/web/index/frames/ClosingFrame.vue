<script setup lang="ts">
import { computed } from 'vue';
import type { z } from 'zod';
import type { userInfoSchema } from '~/cli/user_info/user_schema';
import RebasedButton from '../../components/rebased/RebasedButton.vue';
import { pageUrl } from '../../components/sitePages';
import { entered } from './frameProgress';
import { FRAME_STAGE } from './frameStage';

const { userInfo, gitlabYear, base, progress } = defineProps<{
  userInfo: z.infer<typeof userInfoSchema>;
  gitlabYear: string;
  base: string;
  progress: number;
}>();

const dashboard = computed(() => pageUrl(base, 'overview', window.location.href));

const shareUrl = computed(
  () =>
    `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(window.location.href)}&title=${encodeURIComponent(`My GitLab Rebased ${gitlabYear}`)}`,
);

const entrance = computed(() => ({ '--entrance': entered(progress) }));
</script>

<template>
  <div :class="['gl-flex gl-flex-col gl-items-center gl-justify-center gl-text-center', FRAME_STAGE]">
    <div class="entrance gl-flex gl-max-w-full gl-flex-col gl-items-center" :style="entrance">
      <div class="gl-text-[2.5rem] gl-leading-1 gl-mb-4 md:gl-text-[3.75rem] md:gl-mb-5">🎉</div>
      <h2
        class="gl-text-size-h1-xl gl-leading-42 md:gl-text-[3rem] md:gl-leading-1 gl-font-bold gl-text-default gl-mb-5"
      >
        What a year!
      </h2>
      <p class="gl-text-size-h2 gl-leading-28 gl-text-default gl-max-w-62 gl-mb-0">
        Thanks for being an amazing contributor. Here's to an even more impactful {{ Number(gitlabYear) + 1 }}!
      </p>
      <div class="gl-mt-5 gl-flex gl-flex-col md:gl-mt-7 gl-gap-5 gl-items-center gl-justify-center">
        <RebasedButton :href="dashboard" variant="confirm">Explore Full Dashboard →</RebasedButton>
        <RebasedButton :href="shareUrl" target="_blank" rel="noopener noreferrer" icon="linkedin">
          Share on LinkedIn
        </RebasedButton>
      </div>
      <p class="gl-mt-5 gl-mb-0 md:gl-mt-7 gl-text-subtle gl-text-base gl-leading-20 gl-wrap-break-word">
        GitLab Rebased {{ gitlabYear }} • @{{ userInfo.username }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.entrance {
  opacity: var(--entrance);
  transform: translateY(calc((1 - var(--entrance)) * 1.5rem));
}

.entrance:focus-within {
  opacity: 1;
  transform: none;
}
</style>
