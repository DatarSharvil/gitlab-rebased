<script setup lang="ts">
import { onUnmounted, ref, useTemplateRef, watch } from 'vue';
import RebasedButton from '../components/rebased/RebasedButton.vue';
import { STRIDE } from './game/engine';
import { COLLECTIBLES } from './game/level';
import './game/gameTokens.css';
import {
  collectedPitch,
  RUNNER_SOUND_NAMES,
  RUNNER_SOUNDS,
  type RunnerSound,
  type RunnerSoundName,
  renderSound,
  runnerSounds,
  soundSeconds,
} from './game/runnerSound';

const SCOPE_RATE = 8000;
const SCOPE = { width: 560, height: 120 };

const sounds = runnerSounds();
const last = ref<RunnerSoundName>('jump');
const got = ref(0);
const scope = useTemplateRef<HTMLCanvasElement>('scope');

const pitchOf = (name: RunnerSoundName) => (name === 'collect' ? collectedPitch(got.value) : 1);

const trace = (name: RunnerSoundName) => {
  const context = scope.value?.getContext('2d');
  if (!context) return;
  const samples = renderSound(RUNNER_SOUNDS[name], SCOPE_RATE, pitchOf(name));
  const middle = SCOPE.height / 2;
  context.clearRect(0, 0, SCOPE.width, SCOPE.height);
  context.fillStyle = getComputedStyle(scope.value as HTMLCanvasElement).color;
  for (let x = 0; x < SCOPE.width; x++) {
    const from = Math.floor((x / SCOPE.width) * samples.length);
    const to = Math.max(from + 1, Math.floor(((x + 1) / SCOPE.width) * samples.length));
    let low = 0;
    let high = 0;
    for (let i = from; i < to; i++) {
      low = Math.min(low, samples[i] ?? 0);
      high = Math.max(high, samples[i] ?? 0);
    }
    context.fillRect(x, middle - high * middle, 1, Math.max(1, (high - low) * middle));
  }
};

const holding = ref<RunnerSoundName | null>(null);
let strides = 0;

const release = () => {
  window.clearInterval(strides);
  if (holding.value) sounds.stop(RUNNER_SOUNDS[holding.value]);
  holding.value = null;
};

const held = (name: RunnerSoundName) => name === 'step' || !!(RUNNER_SOUNDS[name] as RunnerSound).loop;

const play = (name: RunnerSoundName) => {
  const again = holding.value === name;
  release();
  last.value = name;
  if (again) return;
  if (name === 'collect') got.value = (got.value % COLLECTIBLES.length) + 1;
  sounds.play(RUNNER_SOUNDS[name], pitchOf(name));
  if (!held(name)) return;
  holding.value = name;
  if (name === 'step') strides = window.setInterval(() => sounds.play(RUNNER_SOUNDS[name]), STRIDE * 1000);
};

watch([last, got, scope], () => trace(last.value), { immediate: true, flush: 'post' });
onUnmounted(() => {
  release();
  sounds.close();
});
</script>

<template>
  <div class="sound-bench game-tokens gl-dark-scope">
    <canvas ref="scope" class="scope" :width="SCOPE.width" :height="SCOPE.height" aria-hidden="true" />
    <p class="shown">
      {{ RUNNER_SOUNDS[last].label }} · {{ Math.round(soundSeconds(RUNNER_SOUNDS[last]) * 1000) }} ms · volume
      {{ RUNNER_SOUNDS[last].volume }}
    </p>
    <p class="shown">
      Run and Glide hold until you press them again. Run steps once a stride. Collect rises a semitone for each
      collectible held, {{ COLLECTIBLES.length }} in all.
    </p>
    <div class="keys">
      <RebasedButton v-for="name in RUNNER_SOUND_NAMES" :key="name" :selected="name === last" @click="play(name)">
        {{ RUNNER_SOUNDS[name].label }}{{ holding === name ? ' ■' : '' }}
        {{ name === 'collect' && got ? ` ${got}` : '' }}
      </RebasedButton>
    </div>
  </div>
</template>

<style scoped>
.sound-bench {
  display: grid;
  gap: 12px;
  width: 592px;
  max-width: 100%;
  padding: 16px;
  color: var(--gl-text-color-default);
  background: var(--gl-background-color-default);
}

.scope {
  width: 100%;
  color: var(--gl-text-color-subtle);
}

.shown {
  margin: 0;
  font-variant-numeric: tabular-nums;
}

.keys {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
