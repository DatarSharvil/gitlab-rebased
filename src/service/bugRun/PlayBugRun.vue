<script setup lang="ts">
import GateCanvas from '~/web/index/GateCanvas.vue';
import '~/web/index/game/gameTokens.css';
import BugRun from '~/web/sideQuest/bugRun/BugRun.vue';
import type { Application } from '../authorising/authorisation';
import { useViewer } from '../authorising/useViewer';
import { useBoardConnection } from '../serving/bugRunBoard';

const { application = undefined } = defineProps<{ application?: Application }>();

const { viewer } = useViewer(() => application);

useBoardConnection(() => viewer.value !== undefined);

const leave = (): void => location.assign('/');
</script>

<template>
  <section class="play game-tokens gl-dark-scope" aria-label="Bug run">
    <div class="field" aria-hidden="true"><GateCanvas /></div>
    <BugRun class="over" context="play" @leave="leave" />
  </section>
</template>

<style scoped>
.play {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: #0f0e13;
  color: var(--fg);
}
.field {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.play .over {
  position: absolute;
  inset: 0;
  background: none;
}
</style>
