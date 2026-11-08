<script setup lang="ts">
import { computed } from 'vue';
import { captionOf, padded } from './game/levelText';
import type { LevelId, StoryLevel } from './storyLevels';

const { story, done, counted = undefined } = defineProps<{ story: StoryLevel; done: boolean; counted?: number }>();

const PALE_SKY: ReadonlySet<LevelId> = new Set(['boardwalk']);

const caption = computed(() => captionOf(story, done, counted));
</script>

<template>
  <div class="caption" :class="{ banded: PALE_SKY.has(story.id) }">
    <p class="eyebrow">
      <i>{{ padded(story.hud.number) }}</i><span>{{ story.name }}</span><em>{{ story.code }}</em>
    </p>
    <h2>
      <template v-for="(phrase, index) in caption.headline" :key="index">
        <template v-if="typeof phrase === 'string'">{{ phrase }}</template>
        <b v-else-if="phrase.key">{{ phrase.text }}</b>
        <template v-else>{{ phrase.text }}</template>
      </template>
    </h2>
    <p v-if="caption.body" class="body">{{ caption.body }}</p>
    <p v-if="caption.counter" class="counter">{{ caption.counter }}</p>
  </div>
</template>

<style scoped>
.caption {
  position: absolute;
  z-index: 4;
  left: max(28px, 5vw);
  top: calc(15vh + var(--st));
  width: min(44vw, 640px);
  pointer-events: none;
  color: var(--fg);
  animation: caption-in 0.32s steps(4) both;
}
.eyebrow {
  display: flex;
  gap: 12px;
  align-items: baseline;
  margin: 0 0 16px;
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  color: var(--fg2);
}
.eyebrow i {
  display: none;
}
.eyebrow span {
  color: var(--fg);
}
.eyebrow em {
  font-style: normal;
  font-size: 10px;
}
h2 {
  margin: 0;
  font: 600 clamp(36px, 4.6vw, 84px) / 0.94 var(--f-sans);
  letter-spacing: -0.045em;
  overflow-wrap: anywhere;
  text-wrap: balance;
  text-shadow:
    0 1px 0 rgba(11, 12, 34, 0.35),
    0 0 18px rgba(11, 12, 34, 0.35);
}
h2 b {
  font-weight: inherit;
  background: var(--fg);
  color: var(--bg);
  padding: 0.03em 0.08em 0;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
  font-variant-numeric: tabular-nums;
}
p.body,
p.counter {
  margin: 16px 0 0;
  max-width: 44ch;
  font: 500 13px / 1.6 var(--f-mono);
  letter-spacing: 0.02em;
  text-shadow:
    0 1px 0 rgba(11, 12, 34, 0.6),
    0 0 10px rgba(11, 12, 34, 0.6);
}
p.counter {
  margin-top: 10px;
  color: var(--fg2);
}
.banded {
  margin: -14px 0 0 -16px;
  padding: 14px 16px;
  background: rgba(11, 12, 34, 0.78);
}
@keyframes caption-in {
  0% {
    opacity: 0;
    transform: translateX(-14px);
  }
  50% {
    opacity: 1;
  }
  70% {
    opacity: 0.25;
  }
  100% {
    opacity: 1;
    transform: none;
  }
}
@media (max-width: 759px) {
  .caption {
    left: 20px;
    right: 20px;
    width: auto;
    top: calc(84px + var(--st));
  }
  .eyebrow {
    margin-bottom: 8px;
  }
  h2 {
    font-size: clamp(26px, 7.6vw, 40px);
  }
  p.body {
    margin-top: 8px;
    font-size: 11px;
  }
  p.counter {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .caption {
    animation: none;
  }
}
@media (max-height: 520px) and (orientation: landscape) {
  .caption {
    left: max(18px, var(--sl));
    right: auto;
    top: calc(42px + var(--st));
    width: min(48vw, 420px);
  }
  .eyebrow {
    margin-bottom: 6px;
    font-size: 9px;
  }
  h2 {
    font-size: clamp(20px, 7.2vh, 34px);
  }
  p.body,
  p.counter {
    margin-top: 6px;
    font-size: 10px;
    line-height: 1.45;
    max-width: 40ch;
  }
  p.counter {
    display: block;
    margin-top: 4px;
  }
}
@media (max-height: 330px) and (orientation: landscape) {
  .caption {
    top: calc(34px + var(--st));
  }
  p.body {
    display: none;
  }
  p.counter {
    margin-top: 4px;
  }
  h2 {
    font-size: clamp(18px, 7vh, 26px);
  }
}
</style>
