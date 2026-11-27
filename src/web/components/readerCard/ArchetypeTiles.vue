<script setup lang="ts">
import { type ComponentPublicInstance, useTemplateRef } from 'vue';
import type { ArchetypeKey } from '../../index/archetype';
import { LOOKS } from '../../index/game/end/archetypeLooks';
import { CARD_MOTION } from '../../index/game/end/cardMotion';
import RebasedButton from '../rebased/RebasedButton.vue';
import { paintArt } from './emblemFrames';
import { useEmblemLoop } from './useEmblemLoop';

const {
  yours,
  how,
  figures,
  workings,
  pressed = undefined,
} = defineProps<{
  yours: ArchetypeKey;
  how: Record<ArchetypeKey, string>;
  figures: Partial<Record<ArchetypeKey, string>>;
  workings: readonly string[];
  pressed?: ArchetypeKey | null;
}>();

const emit = defineEmits<{ view: [key: ArchetypeKey] }>();

const list = useTemplateRef<HTMLUListElement>('list');
const interactive = pressed !== undefined;
const thumbs = new Map<ArchetypeKey, HTMLCanvasElement>();

const thumb = (key: ArchetypeKey) => (element: Element | ComponentPublicInstance | null) => {
  if (element instanceof HTMLCanvasElement) thumbs.set(key, element);
  else thumbs.delete(key);
};

useEmblemLoop({
  target: list,
  every: CARD_MOTION.thumbFrame,
  paint: (t) => {
    for (const [key, element] of thumbs) paintArt(element, key, CARD_MOTION.thumbSize, t);
  },
});
</script>

<template>
  <div v-if="interactive">
    <ul ref="list" class="archrow">
      <li v-for="look in LOOKS" :key="look.key">
        <RebasedButton :aria-pressed="look.key === pressed" @click="emit('view', look.key)">
          <canvas
            :ref="thumb(look.key)"
            :width="CARD_MOTION.thumbSize"
            :height="CARD_MOTION.thumbSize"
            aria-hidden="true"
          />
          <span>{{ look.role }}{{ look.key === yours ? ' (you)' : '' }}</span>
          <small class="archhow">{{ how[look.key] }}</small>
          <small v-if="figures[look.key]" class="archfig">{{ figures[look.key] }}</small>
        </RebasedButton>
      </li>
    </ul>
    <details class="archwhy">
      <summary>How does this work?</summary>
      <p v-for="working in workings" :key="working">{{ working }}</p>
    </details>
  </div>
  <div v-else>
    <ul ref="list" class="tiles">
      <li v-for="look in LOOKS" :key="look.key" :class="{ yours: look.key === yours }">
        <canvas
          :ref="thumb(look.key)"
          :width="CARD_MOTION.thumbSize"
          :height="CARD_MOTION.thumbSize"
          aria-hidden="true"
        />
        <span class="numeral">{{ look.roman }}</span>
        <h3 class="role">{{ look.role }}{{ look.key === yours ? ' (you)' : '' }}</h3>
        <p class="desc">{{ look.desc }}</p>
        <p class="how">{{ how[look.key] }}</p>
        <p v-if="figures[look.key]" class="figure">{{ figures[look.key] }}</p>
      </li>
    </ul>
    <details class="why">
      <summary>How does this work?</summary>
      <p v-for="working in workings" :key="working">{{ working }}</p>
    </details>
  </div>
</template>

<style scoped>
.archrow {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 8px;
}
.archrow li > * {
  width: 100%;
  display: block;
  min-height: 0;
  height: auto;
  background: transparent;
  border: 1px solid rgba(247, 247, 245, 0.14);
  padding: 6px;
  border-radius: 0;
  color: var(--fg);
  font: 500 12px / 1.3 var(--f-sans);
  white-space: normal;
  cursor: pointer;
  text-align: left;
}
.archrow li > *:hover {
  background: transparent;
  color: var(--fg);
}
.archrow canvas {
  display: block;
  width: 100%;
  height: auto;
  margin-bottom: 6px;
}
.archrow li > [aria-pressed="true"] {
  border-color: var(--fg);
}
.archhow {
  letter-spacing: 0.1em;
  display: block;
  margin-top: 4px;
  font: 400 11px / 1.3 var(--f-sans);
  color: var(--fg2);
}
.archfig {
  letter-spacing: 0.1em;
  display: block;
  margin-top: 4px;
  font: 500 10px / 1.3 var(--f-mono);
  color: var(--fg);
}
.archwhy {
  margin-top: 12px;
  font: 400 12px / 1.5 var(--f-sans);
  color: var(--fg2);
}
.archwhy summary {
  cursor: pointer;
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  color: var(--fg);
}
.archwhy summary:focus-visible {
  outline: 2px solid var(--fg);
  outline-offset: 2px;
}
.archwhy p {
  margin: 8px 0 0;
}
.archrow li > *:focus-visible {
  outline: 2px solid var(--fg);
  outline-offset: 2px;
}
@media (max-width: 860px) {
  .archrow {
    grid-template-columns: repeat(3, 1fr);
  }
}
.tiles {
  margin: 0;
  padding: 1px;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1px;
}
@media (min-width: 768px) {
  .tiles {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (min-width: 1200px) {
  .tiles {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
}
.tiles li {
  min-width: 0;
  padding: 12px;
  box-shadow: 0 0 0 1px var(--color-tile-edge);
}
.tiles li.yours {
  position: relative;
  z-index: 1;
  box-shadow: 0 0 0 1px var(--gl-text-color-strong);
}
.tiles canvas {
  display: block;
  width: 100%;
  height: auto;
  margin-bottom: 12px;
}
.numeral {
  display: block;
  font: 500 11px / 1 var(--default-mono-font-family);
  letter-spacing: 0.08em;
  color: var(--gl-text-color-subtle);
}
.role {
  margin: 6px 0 8px;
  font: 600 20px / 1.1 var(--default-font-family);
  letter-spacing: -0.02em;
  color: var(--gl-text-color-strong);
}
.desc {
  margin: 0 0 8px;
  font-size: 13px;
  line-height: 1.45;
  color: var(--gl-text-color-default);
}
.how,
.figure,
.why {
  font: 500 11px / 1.5 var(--default-mono-font-family);
  letter-spacing: 0.02em;
  color: var(--gl-text-color-subtle);
}
.how {
  margin: 0;
}
.figure {
  margin: 8px 0 0;
  padding-top: 8px;
  border-top: 1px solid var(--color-tile-edge);
  color: var(--gl-text-color-strong);
}
.why {
  margin-top: 20px;
  font-size: 13px;
  line-height: 1.6;
}
.why summary {
  cursor: pointer;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--gl-text-color-strong);
}
.why summary:focus-visible {
  outline: 2px solid var(--gl-text-color-strong);
  outline-offset: 2px;
}
.why p {
  max-width: 70ch;
  margin: 8px 0 0;
}
</style>
