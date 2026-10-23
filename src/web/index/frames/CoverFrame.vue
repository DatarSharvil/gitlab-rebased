<script setup lang="ts">
import { computed } from 'vue';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import RebasedButton from '../../components/rebased/RebasedButton.vue';
import { coverFrameCopy, coverPresence } from './coverFrame';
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
  <div
    class="gl-dark-scope gl-relative gl-flex gl-h-full gl-items-start gl-overflow-hidden px-[clamp(20px,5vw,72px)] gl-pt-18 bg-(--bg) text-(--ink) gl-antialiased [color-scheme:dark] md:gl-items-end md:gl-pt-0 md:pb-[clamp(88px,14vh,130px)]"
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
        class="mt-[22px] max-w-[36ch] leading-[1.4] text-[clamp(18px,1.8vw,24px)]"
      >
        {{ clause.join('') }}
      </p>
      <div class="mt-[26px] gl-flex gl-flex-wrap gl-items-center gap-[14px]">
        <RebasedButton
          variant="confirm"
          :tabindex="present ? undefined : -1"
          @click="emit('begin', $event.detail === 0)"
        >
          Begin
        </RebasedButton>
        <span
          v-for="[key, value] in shown.caption"
          :key="key"
          class="gl-font-monospace gl-text-sm text-(--mute) gl-wrap-anywhere"
          >{{ key }} {{ value }}</span
        >
        <span class="gl-hidden gl-font-monospace gl-text-sm text-(--mute) pointer-fine:gl-inline">or press Enter</span>
      </div>
    </div>
  </div>
</template>
