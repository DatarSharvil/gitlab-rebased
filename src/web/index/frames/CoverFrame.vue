<script setup lang="ts">
import { computed } from 'vue';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import RebasedButton from '../../components/rebased/RebasedButton.vue';
import { coverFrameCopy, coverPresence } from './coverFrame';
import FrameShell from './FrameShell.vue';
import { shownCopy, spoken } from './frameCopy';

const { username, gitlabYear, progress } = defineProps<{
  username: string;
  gitlabYear: string;
  progress: number;
}>();

const emit = defineEmits<{ begin: [keyboard: boolean] }>();

const reducedMotion = useReducedMotion();
const shown = computed(() => shownCopy(coverFrameCopy(username, gitlabYear)));
const presence = computed(() => coverPresence(progress, reducedMotion.value));
const present = computed(() => presence.value > 0.5);
</script>

<template>
  <FrameShell
    class="gl-flex gl-items-center gl-justify-center gl-overflow-hidden gl-text-center"
    :style="{ opacity: presence, pointerEvents: present ? undefined : 'none' }"
  >
    <div class="gl-flex gl-min-w-0 gl-max-w-full gl-flex-col gl-items-center">
      <h1
        class="gl-font-semibold leading-[.88] tracking-[-.05em] text-[clamp(56px,18vw,120px)] md:text-[clamp(76px,11vw,184px)]"
        :aria-label="spoken(shown.headline)"
      >
        <template v-for="(phrase, index) in shown.headline" :key="index">
          <span v-if="typeof phrase === 'string'" class="gl-block">{{ phrase.trim() }}</span>
          <span v-else class="gl-block text-(--orange)">{{ phrase.text }}</span>
        </template>
      </h1>
      <p
        v-for="(clause, index) in shown.body"
        :key="index"
        class="gl-mt-6 max-w-[36ch] leading-[1.4] text-(--mute) text-[clamp(18px,1.8vw,24px)]"
      >
        <template v-for="(phrase, at) in clause" :key="at">
          <template v-if="typeof phrase === 'string'">{{ phrase }}</template>
          <b v-else class="gl-font-semibold text-(--ink)">{{ phrase.text }}</b>
        </template>
      </p>
      <div class="gl-mt-7 gl-flex gl-flex-wrap gl-items-center gl-justify-center gl-gap-5">
        <RebasedButton
          variant="confirm"
          :tabindex="present ? undefined : -1"
          @click="emit('begin', $event.detail === 0)"
        >
          Begin
        </RebasedButton>
        <span class="gl-hidden gl-font-monospace gl-text-sm text-(--mute) pointer-fine:gl-inline">or press Enter</span>
      </div>
    </div>
  </FrameShell>
</template>
