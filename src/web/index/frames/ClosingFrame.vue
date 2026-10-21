<script setup lang="ts">
import { computed } from 'vue';
import type { z } from 'zod';
import type { userInfoSchema } from '~/cli/user_info/user_schema';
import RebasedIcon from '../../components/rebased/RebasedIcon.vue';
import { pageUrl } from '../../components/sitePages';
import { closingFrameCopy, linkedInShareUrl } from './closingFrame';
import { entered } from './frameProgress';

const { userInfo, gitlabYear, base, progress } = defineProps<{
  userInfo: z.infer<typeof userInfoSchema>;
  gitlabYear: string;
  base: string;
  progress: number;
}>();

const copy = computed(() => closingFrameCopy(gitlabYear, userInfo.username));

const dashboard = computed(() => pageUrl(base, 'overview', window.location.href));

const shareUrl = computed(() => linkedInShareUrl(window.location.href, gitlabYear));

const entrance = computed(() => ({ '--entrance': entered(progress) }));
</script>

<template>
  <div
    class="gl-flex gl-h-svh gl-flex-col gl-items-center gl-justify-center gl-overflow-hidden gl-pt-[max(9vh,58px)] gl-pb-[max(11vh,96px)] gl-px-[max(6vw,1rem)] gl-text-center md:gl-pt-[max(11vh,70px)] md:gl-pb-[max(10vh,96px)]"
  >
    <div class="entrance gl-flex gl-max-w-full gl-flex-col gl-items-center" :style="entrance">
      <svg
        aria-hidden="true"
        class="gl-hidden gl-text-neutral-0 gl-w-12 gl-h-12 md:gl-block md:gl-w-13 md:gl-h-13 gl-mx-auto gl-mb-3"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
        <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
        <path d="M4 22h16" />
        <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
        <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
        <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
      </svg>
      <div class="gl-text-[2.5rem] gl-leading-1 gl-mb-4 md:gl-text-[3.75rem] md:gl-mb-5">🎉</div>
      <h2
        class="gl-text-size-h1-xl gl-leading-42 md:gl-text-[3rem] md:gl-leading-1 gl-font-bold gl-text-neutral-0 gl-mb-5"
      >
        What a year!
      </h2>
      <p class="gl-text-size-h2 gl-leading-28 gl-text-neutral-0 gl-max-w-62 gl-mb-0">{{ copy.thanks }}</p>
      <div class="gl-mt-5 gl-flex gl-flex-col md:gl-mt-7 gl-gap-5 gl-items-center gl-justify-center">
        <a
          :href="dashboard"
          class="gl-inline-block gl-px-6 gl-py-5 md:gl-px-7 gl-bg-brand-white gl-text-brand-purple-02p gl-rounded-full gl-font-bold gl-text-500-fixed gl-leading-28 hover:gl-scale-105 gl-transition-transform"
        >
          Explore Full Dashboard →
        </a>
        <a
          :href="shareUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="gl-inline-flex gl-items-center gl-gap-3 gl-px-6 gl-py-4 bg-[#0A66C2] gl-text-neutral-0 gl-rounded-full gl-font-bold hover:gl-scale-105 gl-transition-transform"
        >
          <RebasedIcon name="linkedin" />
          Share on LinkedIn
        </a>
      </div>
      <p class="gl-mt-5 gl-mb-0 md:gl-mt-7 gl-text-neutral-0 gl-text-base gl-leading-20 gl-wrap-break-word">
        {{ copy.signOff }}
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
