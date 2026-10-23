<script setup lang="ts">
// PROTOTYPE, throwaway: sign-in and gather on the cover's ground, with the cover's title where the cover puts it.
import { computed } from 'vue';
import FrameShell from '~/web/index/frames/FrameShell.vue';
import StoryEyebrow from '~/web/index/frames/StoryEyebrow.vue';
import StoryGround from './StoryGround.prototype.vue';
import type { Gathering } from './storyLights.prototype';

const { year, gathering } = defineProps<{ year: number; gathering: Gathering }>();

const thisYear = new Date().getUTCFullYear();

const says = computed(() => {
  if (gathering.kind === 'queued') return `Your ${year} is in the queue.`;
  if (gathering.kind === 'sets') return `Gathering your ${year}.`;
  if (gathering.kind === 'whole') return `Your ${year} is gathered.`;
  return undefined;
});

const readout = computed(() =>
  Object.entries(gathering)
    .map(([key, value]) => (key === 'kind' ? value : `${key} ${value}`))
    .join(' · '),
);
</script>

<template>
  <FrameShell
    class="gl-flex gl-min-h-svh gl-items-start gl-overflow-hidden gl-pt-18 gl-pb-12 md:gl-items-end md:gl-pt-0 md:gl-pb-13"
  >
    <StoryGround :gathering="gathering" />
    <StoryEyebrow />

    <div class="gl-relative gl-z-1 gl-w-full gl-min-w-0 md:max-w-[min(60vw,880px)]">
      <Transition name="prototype-says" mode="out-in">
        <h1
          v-if="says"
          :key="says"
          aria-live="polite"
          class="gl-font-semibold leading-[1.02] tracking-[-.045em] text-[clamp(40px,11vw,64px)] md:text-[clamp(48px,5.6vw,88px)]"
        >
          {{ says }}
        </h1>
        <h1
          v-else
          class="ml-[-.07em] gl-font-semibold leading-[.84] tracking-[-.06em] text-[clamp(68px,22vw,150px)] md:text-[clamp(76px,17vw,280px)]"
        >
          <span class="gl-block">Rebased</span>
          <span class="gl-block">{{ thisYear }}</span>
        </h1>
      </Transition>
      <div class="[&_p]:[text-shadow:0_0_16px_rgba(19,18,25,.85),0_2px_28px_rgba(19,18,25,.7)]">
        <slot />
      </div>
    </div>

    <p
      class="gl-absolute bottom-[16px] left-[50%] translate-x-[-50%] gl-whitespace-nowrap gl-font-monospace text-[11px] text-(--mute)"
    >
      prototype · {{ readout }}
    </p>
  </FrameShell>
</template>

<style scoped>
.prototype-says-enter-active,
.prototype-says-leave-active {
  transition:
    opacity 0.45s ease,
    transform 0.45s ease;
}

.prototype-says-enter-from,
.prototype-says-leave-to {
  opacity: 0;
  transform: translateY(0.15em);
}

@media (prefers-reduced-motion: reduce) {
  .prototype-says-enter-active,
  .prototype-says-leave-active {
    transition: none;
  }
}
</style>
