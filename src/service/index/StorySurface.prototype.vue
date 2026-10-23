<script setup lang="ts">
// PROTOTYPE, throwaway: sign-in and gather on the cover's ground, with the cover's title where the cover puts it.
import { computed } from 'vue';
import { TANUKI_PATH, TANUKI_VIEW } from '~/web/index/frames/cardScene';
import FrameShell from '~/web/index/frames/FrameShell.vue';
import StoryEyebrow from '~/web/index/frames/StoryEyebrow.vue';
import StoryGround from './StoryGround.prototype.vue';
import { dimsFor, type Gathering } from './storyLights.prototype';

const { year, gathering, invented = false } = defineProps<{ year: number; gathering: Gathering; invented?: boolean }>();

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

const TANUKI_BOX = `${TANUKI_VIEW.x} ${TANUKI_VIEW.y} ${TANUKI_VIEW.width} ${TANUKI_VIEW.height}`;
</script>

<template>
  <FrameShell
    :class="dimsFor(gathering) && 'max-md:pt-[330px]!'"
    class="gl-flex gl-min-h-svh gl-items-start overflow-x-clip gl-pt-18 gl-pb-12 md:gl-items-end md:pt-[112px]! md:gl-pb-13"
  >
    <StoryGround :gathering="gathering" />
    <div
      class="gl-pointer-events-none gl-absolute inset-[0] transition-opacity duration-700 motion-reduce:transition-none"
      :style="{ opacity: dimsFor(gathering) ? 0.16 : 1 }"
    >
      <StoryEyebrow />
    </div>
    <p
      class="gl-absolute top-[72px] left-[24px] gl-z-1 gl-flex gl-items-center gap-[6px] text-[22px] gl-font-semibold tracking-[-.02em] md:top-[28px] md:left-[80px] md:text-[26px]"
    >
      <svg :viewBox="TANUKI_BOX" aria-hidden="true" class="h-[1em] w-[1em]">
        <path :d="TANUKI_PATH" fill="currentColor" />
      </svg>
      GitLab
    </p>

    <div class="gl-relative gl-z-1 gl-w-full gl-min-w-0 md:max-w-[min(72vw,900px)]">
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
          class="ml-[-.07em] gl-font-semibold leading-[.84] tracking-[-.06em] text-[clamp(68px,22vw,150px)] md:text-[clamp(64px,min(17vw,27svh),280px)]"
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
      class="gl-absolute bottom-[16px] left-[50%] w-max max-w-[90vw] translate-x-[-50%] gl-text-center gl-font-monospace text-[11px] text-(--mute)"
    >
      prototype · {{ readout
      }}<template v-if="invented && dimsFor(gathering)"> · set counts and requests invented</template>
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
