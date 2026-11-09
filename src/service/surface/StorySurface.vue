<script setup lang="ts">
import { computed } from 'vue';
import GateCanvas from '~/web/index/GateCanvas.vue';
import GameLockup from '~/web/index/game/GameLockup.vue';
import { STORY_INKS } from '~/web/index/palette';
import { type Gathering, hudOf, REST } from './runShown';

const { gathering = REST, year = new Date().getUTCFullYear() } = defineProps<{
  gathering?: Gathering;
  year?: number;
}>();

const thisYear = new Date().getUTCFullYear();

const sentence = computed(() => {
  if (gathering.kind === 'queued') return ['Your ', year, ' is in the queue.'];
  if (gathering.kind === 'sets') return ['Gathering your ', year, '.'];
  if (gathering.kind === 'whole') return ['Your ', year, ' is gathered.'];
  return ['Rebased ', thisYear, ''];
});

const hud = computed(() => hudOf(gathering));
</script>

<template>
  <div class="surface gl-dark-scope gl-antialiased scheme-dark" :style="STORY_INKS">
    <GateCanvas />
    <div class="hud">
      <p class="lockup"><GameLockup /><span class="gl-sr-only">GitLab</span></p>
      <p v-if="hud" class="readout" aria-hidden="true" data-hud>{{ hud }}</p>
    </div>
    <div class="column">
      <div class="panel">
        <div aria-live="polite">
          <h1 class="cover-headline">
            {{ sentence[0] }}<span class="year">{{ sentence[1] }}</span>{{ sentence[2] }}
          </h1>
        </div>
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.surface {
  --fg: #f7f7f5;
  --fg2: rgba(247, 247, 245, 0.62);
  --st: env(safe-area-inset-top, 0px);
  --sl: env(safe-area-inset-left, 0px);
  --sr: env(safe-area-inset-right, 0px);
  --f-mono: "GitLab Mono", "JetBrains Mono", ui-monospace, monospace;
  position: relative;
  min-height: 100svh;
  background: #0f0e13;
  color: var(--fg);
}
.hud {
  position: absolute;
  inset: 0 0 auto;
  z-index: 1;
  pointer-events: none;
}
.lockup {
  position: absolute;
  left: max(24px, var(--sl));
  top: calc(24px + var(--st));
  height: 20px;
  margin: 0;
  color: var(--fg);
}
.readout {
  position: absolute;
  right: max(24px, var(--sr));
  top: calc(28px + var(--st));
  margin: 0;
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  white-space: nowrap;
  color: var(--fg);
}
.column {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100svh;
  padding: calc(72px + var(--st)) 16px 48px;
}
.panel {
  width: min(100%, 560px);
  padding: 30px 24px 24px;
  background: #050408;
  color: var(--ink);
}
.year {
  color: #f7b951;
}
@media (max-height: 520px) and (orientation: landscape) {
  .lockup {
    left: max(18px, var(--sl));
    top: calc(14px + var(--st));
    height: 15px;
  }
  .readout {
    right: max(18px, var(--sr));
    top: calc(15px + var(--st));
    font-size: 11px;
  }
  .column {
    padding-top: calc(44px + var(--st));
  }
}
</style>
