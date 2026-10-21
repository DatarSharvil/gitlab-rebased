<script setup lang="ts">
import { computed } from 'vue';
import type { z } from 'zod';
import type { userInfoSchema } from '~/cli/user_info/user_schema';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import RebasedAvatar from '../../components/rebased/RebasedAvatar.vue';
import RebasedIcon from '../../components/rebased/RebasedIcon.vue';
import { scrollCueOpacity } from './coverFrame';

const { userInfo, gitlabYear, progress } = defineProps<{
  userInfo: z.infer<typeof userInfoSchema>;
  gitlabYear: string;
  progress: number;
}>();

const reducedMotion = useReducedMotion();

const cue = computed(() => ({ opacity: scrollCueOpacity(progress, reducedMotion.value) }));
</script>

<template>
  <div
    class="gl-flex gl-h-svh gl-flex-col gl-items-center gl-justify-center gl-overflow-hidden gl-pt-[max(9vh,58px)] gl-pb-[max(11vh,96px)] gl-px-[max(6vw,1rem)] gl-text-center md:gl-pt-[max(11vh,70px)] md:gl-pb-[max(10vh,96px)]"
  >
    <h1
      class="gl-flex gl-flex-col gl-items-center gl-gap-2 gl-text-[3rem] gl-leading-1 md:gl-text-[4.5rem] md:gl-leading-1 gl-font-bold gl-tracking-tight gl-text-neutral-0"
    >
      <span>GitLab</span>

      <span class="gl-flex gl-flex-wrap gl-items-center gl-justify-center gl-gap-x-3 gl-gap-y-2 md:gl-gap-x-5">
        <span>Rebased</span>

        <svg
          aria-hidden="true"
          class="tanuki-icon motion-safe:animate-float gl-w-11 gl-h-11 gl-shrink-0 md:gl-w-12 md:gl-h-12"
          viewBox="95 95 190 180"
          fill="none"
        >
          <path
            d="M265.26416,174.37243l-.2134-.55822-21.19899-55.30908c-.4236-1.08359-1.18542-1.99642-2.17699-2.62689-.98837-.63373-2.14749-.93253-3.32305-.87014-1.1689.06239-2.29195.48925-3.20809,1.21821-.90957.73554-1.56629,1.73047-1.87493,2.85346l-14.31327,43.80662h-57.90965l-14.31327-43.80662c-.30864-1.12299-.96536-2.11791-1.87493-2.85346-.91614-.72895-2.03911-1.15582-3.20809-1.21821-1.17548-.06239-2.33468.23641-3.32297.87014-.99166.63047-1.75348,1.5433-2.17707,2.62689l-21.19891,55.31237-.21348.55493c-6.28158,16.38521-.92929,34.90803,13.05891,45.48782.02621.01641.04922.03611.07552.05582l.18719.14119,32.29094,24.17392,15.97151,12.09024,9.71951,7.34871c2.34117,1.77316,5.57877,1.77316,7.92002,0l9.71943-7.34871,15.96822-12.09024,32.48142-24.31511c.02958-.02299.05588-.04269.08538-.06568,13.97834-10.57977,19.32735-29.09604,13.04905-45.47796Z"
            fill="white"
          />
          <path
            d="M265.26416,174.37243l-.2134-.55822c-10.5174,2.16062-20.20405,6.6099-28.49844,12.81593-.1346.0985-25.20497,19.05805-46.55171,35.19699,15.84998,11.98517,29.6477,22.40405,29.6477,22.40405l32.48142-24.31511c.02958-.02299.05588-.04269.08538-.06568,13.97834-10.57977,19.32735-29.09604,13.04905-45.47796Z"
            fill="rgba(255,255,255,0.85)"
          />
          <path
            d="M160.34962,244.23117l15.97151,12.09024,9.71951,7.34871c2.34117,1.77316,5.57877,1.77316,7.92002,0l9.71943-7.34871,15.96822-12.09024s-13.79772-10.41888-29.6477-22.40405c-15.85327,11.98517-29.65099,22.40405-29.65099,22.40405Z"
            fill="rgba(255,255,255,0.7)"
          />
          <path
            d="M143.44561,186.63014c-8.29111-6.20274-17.97446-10.65531-28.49507-12.81264l-.21348.55493c-6.28158,16.38521-.92929,34.90803,13.05891,45.48782.02621.01641.04922.03611.07552.05582l.18719.14119,32.29094,24.17392s13.79772-10.41888,29.65099-22.40405c-21.34673-16.13894-46.42031-35.09848-46.55499-35.19699Z"
            fill="rgba(255,255,255,0.85)"
          />
          <g class="sparkles">
            <path d="M270,130 L273,140 L283,143 L273,146 L270,156 L267,146 L257,143 L267,140 Z" fill="#FCA326" />
            <path
              d="M120,145 L122,150 L127,152 L122,154 L120,159 L118,154 L113,152 L118,150 Z"
              fill="#FFB84D"
              opacity="0.8"
            />
            <path
              d="M255,235 L257,242 L264,244 L257,246 L255,253 L253,246 L246,244 L253,242 Z"
              fill="#FCA326"
              opacity="0.9"
            />
          </g>
        </svg>

        <span class="gl-tabular-nums">{{ gitlabYear }}</span>
      </span>
    </h1>

    <div class="gl-mt-5 gl-w-15 gl-h-2 gl-rounded-full gl-bg-alpha-light-40 gl-mx-auto"></div>

    <div class="gl-mt-7 gl-flex gl-max-w-full gl-items-center gl-gap-4">
      <img
        v-if="userInfo.avatarUrl"
        :src="userInfo.avatarUrl"
        :alt="userInfo.name"
        width="64"
        height="64"
        fetchpriority="high"
        decoding="async"
        class="gl-w-11 gl-h-11 gl-shrink-0 gl-rounded-full gl-border-4 gl-border-alpha-light-40"
      />
      <RebasedAvatar v-else class="gl-shrink-0" :entity-name="userInfo.username" :size="64" />
      <div class="gl-min-w-0 gl-text-left">
        <p class="gl-text-neutral-0 gl-font-bold gl-text-size-h2 gl-leading-28 gl-wrap-break-word gl-mb-0">
          {{ userInfo.name }}
        </p>
        <p class="gl-text-neutral-0 gl-wrap-break-word gl-mb-0">@{{ userInfo.username }}</p>
      </div>
    </div>

    <p
      class="gl-mt-7 gl-mb-0 gl-flex gl-items-center gl-gap-2 gl-text-neutral-0 gl-text-base gl-leading-20"
      :style="cue"
    >
      Scroll
      <RebasedIcon name="chevron-down" />
    </p>
  </div>
</template>

<style scoped>
.tanuki-icon {
  filter: drop-shadow(0 4px 12px var(--gl-color-alpha-light-36));
}
</style>
