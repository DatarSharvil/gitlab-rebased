<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import RebasedButton from '../components/rebased/RebasedButton.vue';
import { GATE } from '../index/gateSound';
import '../index/game/gameTokens.css';
import { pageSound } from '../index/pageSound';

const sound = pageSound();
sound.stand(GATE.ambient);

onMounted(() => sound.listen());
onUnmounted(() => sound.leave());
</script>

<template>
  <RebasedButton
    class="game-tokens dashboard-sound"
    category="tertiary"
    size="small"
    :aria-pressed="sound.on.value"
    aria-keyshortcuts="M"
    @click="sound.toggle"
    >Sound <span class="state" aria-hidden="true">{{ sound.on.value ? 'on' : 'off' }}</span>
    <kbd aria-hidden="true">M</kbd></RebasedButton
  >
</template>

<style scoped>
.dashboard-sound {
  position: fixed;
  left: max(24px, var(--sl));
  bottom: calc(22px + var(--sb));
  z-index: 200;
  min-height: 0;
  padding: 4px 6px;
  background-color: color-mix(in srgb, var(--kit-panel) 70%, transparent);
  backdrop-filter: blur(20px) saturate(180%);
  font-family: var(--f-mono);
  letter-spacing: 0.06em;
  text-decoration: none;
}
.state {
  display: inline-block;
  min-width: 3ch;
  color: var(--fg);
}
kbd {
  display: inline-block;
  min-width: 18px;
  margin: 0;
  padding: 3px 4px;
  border: 1px solid var(--fg3);
  font: inherit;
  text-align: center;
}
</style>
