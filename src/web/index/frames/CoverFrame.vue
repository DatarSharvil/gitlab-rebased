<script setup lang="ts">
import { computed } from 'vue';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import RebasedButton from '../../components/rebased/RebasedButton.vue';
import { coverFrameCopy, coverPresence } from './coverFrame';
import FrameShell from './FrameShell.vue';
import { shownCopy } from './frameCopy';
import StoryEyebrow from './StoryEyebrow.vue';

const { username, gitlabYear, progress } = defineProps<{
  username: string;
  gitlabYear: string;
  progress: number;
}>();

const emit = defineEmits<{ begin: [keyboard: boolean] }>();

const reducedMotion = useReducedMotion();
const shown = computed(() => shownCopy(coverFrameCopy(username, gitlabYear)));
const title = computed(() => shown.value.headline.split(' '));
const presence = computed(() => coverPresence(progress, reducedMotion.value));
const present = computed(() => presence.value > 0.5);
</script>

<template>
  <FrameShell
    class="gl-flex gl-items-start gl-overflow-hidden gl-pt-18 md:gl-items-end md:gl-pt-0 md:gl-pb-13"
    :style="{ opacity: presence, pointerEvents: present ? undefined : 'none' }"
  >
    <StoryEyebrow />

    <div class="gl-min-w-0 gl-max-w-full">
      <h1
        class="ml-[-.07em] gl-font-semibold leading-[.84] tracking-[-.06em] text-[clamp(68px,22vw,150px)] md:text-[clamp(76px,17vw,280px)]"
      >
        <template v-for="(word, index) in title" :key="word">
          <template v-if="index"> </template>
          <span class="gl-block">{{ word }}</span>
        </template>
      </h1>
      <p
        v-for="(clause, index) in shown.body"
        :key="index"
        class="gl-mt-6 max-w-[36ch] leading-[1.4] text-[clamp(18px,1.8vw,24px)]"
      >
        {{ clause.join('') }}
      </p>
      <div class="gl-mt-6 gl-flex gl-flex-wrap gl-items-center gl-gap-5">
        <RebasedButton
          variant="confirm"
          :tabindex="present ? undefined : -1"
          @click="emit('begin', $event.detail === 0)"
        >
          Begin
        </RebasedButton>
        <span
          v-for="[ key, value ] in shown.caption"
          :key="key"
          class="gl-font-monospace gl-text-sm text-(--mute) gl-wrap-anywhere"
          >{{ key }} {{ value }}</span
        >
        <span class="gl-hidden gl-font-monospace gl-text-sm text-(--mute) pointer-fine:gl-inline">or press Enter</span>
      </div>
    </div>
  </FrameShell>
</template>
