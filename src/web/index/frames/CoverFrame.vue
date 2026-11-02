<script setup lang="ts">
import { computed } from 'vue';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import RebasedButton from '../../components/rebased/RebasedButton.vue';
import { COVER_COLUMN, coverFrameCopy, coverPresence } from './coverFrame';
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
    :class="['gl-grid gl-content-center gl-justify-items-center gl-text-center', COVER_COLUMN]"
    :style="{ pointerEvents: present ? undefined : 'none' }"
  >
    <div class="gl-flex gl-max-w-full gl-flex-col gl-items-center" :style="{ opacity: presence }">
      <h1 class="cover-headline md:text-[clamp(52px,min(8vw,11vh),128px)]" :aria-label="spoken(shown.headline)">
        <template v-for="(phrase, index) in shown.headline" :key="index">
          <span v-if="typeof phrase === 'string'" class="gl-block">{{ phrase.trim() }}</span>
          <span v-else class="gl-block gl-font-monospace gl-font-normal tracking-[-.02em] text-(--mute)">{{
            phrase.text
          }}</span>
        </template>
      </h1>
      <p v-for="(clause, index) in shown.body" :key="index" class="frame-body max-w-[36ch] text-(--mute)">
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
