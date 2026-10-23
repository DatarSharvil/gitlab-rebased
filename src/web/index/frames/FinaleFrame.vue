<script setup lang="ts">
import { computed } from 'vue';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import { BG, css } from '../palette';
import FinaleHalftone from './FinaleHalftone.vue';
import { FINALE_HEADLINE, finaleFrameCopy } from './finaleFrame';
import { copyPresence } from './frameProgress';
import StoryEyebrow from './StoryEyebrow.vue';

const { progress } = defineProps<{ progress: number }>();

const body = finaleFrameCopy()
  .body.map((clause) => clause.join(''))
  .join(' ');
const [opening, middle, ending] = FINALE_HEADLINE;
const reducedMotion = useReducedMotion();
const presence = computed(() => copyPresence(progress, reducedMotion.value));
const SHADOW = `0 0 16px ${css(BG, 0.85)}, 0 2px 28px ${css(BG, 0.7)}`;
</script>

<template>
  <div
    class="gl-dark-scope gl-relative gl-grid gl-h-full gl-content-center gl-items-center bg-(--bg) gl-px-6 gl-pb-13 gl-pt-10 gl-text-center text-(--ink) gl-antialiased [color-scheme:dark] md:gl-px-12 md:gl-py-13"
  >
    <StoryEyebrow aria-hidden="true" class="gl-z-1" :style="{ opacity: presence }" />
    <div class="gl-mx-auto md:max-w-[min(94vw,1180px)]" :style="{ opacity: presence, textShadow: SHADOW }">
      <h2
        class="mb-[.35em] gl-font-semibold leading-[.98] gl-tracking-tighter gl-text-balance text-[clamp(40px,7.4vw,118px)]"
      >
        {{ opening }}<FinaleHalftone />{{ middle }}<FinaleHalftone mirrored />{{ ending }}
      </h2>
      <p class="gl-text-size-h2 leading-[1.42] md:text-[clamp(20px,1.95vw,27px)]">{{ body }}</p>
    </div>
  </div>
</template>
