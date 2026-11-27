<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue';
import CaptionPhrases from './CaptionPhrases.vue';
import { captionOf, captionTitle, headlineLands, padded, type ReadLine, unflown } from './game/levelText';
import type { StoryLevel } from './storyLevels';

const {
  story,
  done,
  counted = undefined,
  read = [],
  shown = Number.POSITIVE_INFINITY,
  band = undefined,
  onBand = [],
} = defineProps<{
  story: StoryLevel;
  done: boolean;
  counted?: number;
  read?: readonly ReadLine[];
  shown?: number;
  band?: number;
  onBand?: readonly boolean[];
}>();

const FLIGHT = { duration: 600, easing: 'steps(10, end)' } as const;
const MANY = 6;

const caption = computed(() => captionOf(story, done, counted));
const moment = computed(() => (done ? caption.value.moment : []));
const momentListed = computed(() => moment.value.length > 0 && shown > read.length);

const list = useTemplateRef<HTMLUListElement>('list');
const flown = new Set<string>();
watch(
  () => read,
  (lines) => {
    for (const { id, from } of unflown(flown, lines)) {
      const line = list.value?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
      if (!from || !line || typeof line.animate !== 'function') continue;
      const to = line.getBoundingClientRect();
      line.animate(
        [{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: 'none' }],
        FLIGHT,
      );
    }
  },
  { flush: 'post' },
);

const landed = ref(0);
const steps = ref(0);
watch(
  () => done,
  (now, before) => {
    if (now && !before) landed.value++;
    if (!now) {
      landed.value = 0;
      steps.value = 0;
    }
  },
);
watch(
  () => counted,
  (now, before) => {
    if (now !== undefined && before !== undefined && now > before) steps.value++;
  },
);
const flashed = computed(() => (headlineLands(story) ? landed.value : 0));
</script>

<template>
  <div class="caption" :class="{ listed: momentListed }">
    <div class="band" aria-hidden="true" :style="{ height: band === undefined ? '100%' : `${band}px` }"></div>
    <p class="eyebrow">
      <i>{{ padded(story.hud.number) }}</i><span>{{ captionTitle(story) }}</span><small>{{ story.about }}</small
      ><em v-if="story.code">{{ story.code }}</em>
    </p>
    <h2 :key="`payoff-${flashed}`" :class="{ landed: flashed > 0 }"><CaptionPhrases :phrases="caption.headline" /></h2>
    <p v-if="caption.body.length" class="body"><CaptionPhrases :phrases="caption.body" /></p>
    <p v-if="caption.moment.length" class="body moment"><CaptionPhrases :phrases="caption.moment" /></p>
    <p v-if="caption.counter.length" :key="`step-${steps}`" :class="['counter', { step: steps > 0 }]">
      <CaptionPhrases :phrases="caption.counter" />
    </p>
    <ul v-if="read.length || moment.length" ref="list" :class="['read', { many: read.length + 1 > MANY }]">
      <li
        v-for="(line, index) in read"
        :key="line.id"
        :data-id="line.id"
        :class="{ cut: index >= shown, banded: onBand[index] }"
      >
        <CaptionPhrases :phrases="[{ text: line.text, key: !!line.key, dim: false, href: line.href }]" />
      </li>
      <li v-if="moment.length" :class="['moment', { cut: !momentListed, banded: onBand[read.length] }]">
        <CaptionPhrases :phrases="moment" />
      </li>
    </ul>
  </div>
</template>

<style scoped>
.caption {
  position: absolute;
  z-index: 4;
  left: max(28px, 5vw);
  top: calc(15vh + var(--st));
  width: fit-content;
  max-width: min(44vw, 640px);
  margin: -12px 0 0 -14px;
  padding: 12px 14px 14px;
  pointer-events: none;
  color: var(--fg);
  animation: caption-in 0.32s steps(4) both;
}
.band {
  position: absolute;
  z-index: -1;
  inset: 0 0 auto;
  background: rgba(11, 12, 34, 0.8);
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
.eyebrow small {
  min-width: 0;
  margin-left: -6px;
  overflow: hidden;
  font-size: inherit;
  letter-spacing: 0.02em;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.eyebrow small::before {
  content: "· " / "";
}
.eyebrow em {
  flex-shrink: 0;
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
h2 :deep(b) {
  font-weight: inherit;
  /* GitLab Sans: ascent 0.969em, cap height 0.73em, descenders 0.2em */
  background: linear-gradient(var(--fg), var(--fg)) 0 0.239em / 100% 0.93em no-repeat;
  color: var(--bg);
  text-shadow: none;
  padding: 0 0.08em;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
  font-variant-numeric: tabular-nums;
}
p.body,
p.counter {
  margin: 16px 0 0;
  max-width: 44ch;
  font: 500 16px / 1.6 var(--f-mono);
  letter-spacing: 0.02em;
  text-shadow:
    0 1px 0 rgba(11, 12, 34, 0.6),
    0 0 10px rgba(11, 12, 34, 0.6);
}
p.counter {
  margin-top: 10px;
  color: var(--fg2);
}
.read {
  margin: 12px 0 0;
  padding: 0;
  max-width: 44ch;
  list-style: none;
  font: 500 13px / 1.5 var(--f-mono);
  letter-spacing: 0.02em;
  color: var(--fg2);
}
.read.many {
  max-width: none;
  columns: 2;
  column-gap: 24px;
}
.read li {
  box-sizing: border-box;
  width: fit-content;
  max-width: calc(100% + 6px);
  margin-left: -6px;
  padding: 0 6px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  break-inside: avoid;
  background: rgba(11, 12, 34, 0.8);
}
.read li.cut {
  visibility: hidden;
}
.read li.banded {
  background: none;
}
.read li.moment {
  column-span: all;
  margin-top: 6px;
  white-space: normal;
  color: var(--fg);
}
.read :deep(b) {
  color: var(--fg);
  font-weight: 600;
}
@media (min-width: 760px) and ((min-height: 521px) or (orientation: portrait)) {
  .listed p.moment {
    display: none;
  }
}
p.counter :deep(b) {
  color: var(--fg);
  font-weight: 600;
}
h2.landed :deep(b) {
  animation: flash-box 0.4s steps(4);
}
p.counter.step :deep(b) {
  animation: flash-count 0.4s steps(4);
}
@keyframes flash-box {
  0%,
  24%,
  50%,
  74% {
    background-image: linear-gradient(var(--acc), var(--acc));
  }
  25%,
  49%,
  75%,
  100% {
    background-image: linear-gradient(var(--fg), var(--fg));
  }
}
@keyframes flash-count {
  0% {
    color: var(--acc);
    text-shadow: 0 0 10px var(--acc);
  }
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
    max-width: none;
    top: calc(84px + var(--st));
  }
  .eyebrow {
    margin-bottom: 8px;
  }
  .eyebrow small {
    display: none;
  }
  h2 {
    font-size: clamp(26px, 7.6vw, 40px);
  }
  p.body {
    margin-top: 8px;
    font-size: 11px;
  }
  p.counter,
  .read {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .caption,
  h2.landed :deep(b),
  p.counter.step :deep(b) {
    animation: none;
  }
}
@media (max-height: 520px) and (orientation: landscape) {
  .caption {
    left: max(18px, var(--sl));
    right: auto;
    top: calc(42px + var(--st));
    max-width: min(48vw, 420px);
  }
  .eyebrow {
    margin-bottom: 6px;
    font-size: 9px;
  }
  .eyebrow small {
    display: none;
  }
  h2 {
    font-size: clamp(20px, 7.2vh, 34px);
  }
  p.body,
  p.counter {
    margin-top: 6px;
    font-size: 13px;
    line-height: 1.45;
    max-width: 40ch;
  }
  p.counter {
    display: block;
    margin-top: 4px;
  }
  .read {
    display: none;
  }
}
@media (max-height: 330px) and (orientation: landscape) {
  .caption {
    top: calc(34px + var(--st));
  }
  .eyebrow,
  p.body:not(.moment) {
    display: none;
  }
  p.moment {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }
  p.counter {
    margin-top: 4px;
  }
  h2 {
    font-size: clamp(18px, 7vh, 26px);
  }
}
</style>
