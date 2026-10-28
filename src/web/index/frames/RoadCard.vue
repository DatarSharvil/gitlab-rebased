<script setup lang="ts">
import { computed } from 'vue';
import { css, LAVENDER, mix, TANUKI_ORANGE } from '../palette';
import { SCENE_INKS } from './builderScene';
import { TANUKI_PATH, TANUKI_VIEW } from './cardScene';
import { BARCODE_WIDTH, CARD_GLYPHS, CARD_SCENE, handleSize, type RoadCard } from './yourCardFrame';

const { card, year } = defineProps<{ card: RoadCard; year: string }>();

const NIGHT = SCENE_INKS[0] ?? LAVENDER;
const INKS = {
  card: css(LAVENDER),
  print: css(mix(LAVENDER, NIGHT, 0.55)),
  edge: css(mix(LAVENDER, NIGHT, 0.3)),
  panel: css(NIGHT),
  outline: css(mix(LAVENDER, [255, 255, 255], 0.35)),
  rule: css(mix(LAVENDER, NIGHT, 0.6)),
  orange: css(TANUKI_ORANGE),
};

const LEDGER = [0, 1, 2].flatMap((column) => [0, 1, 2, 3, 4].map((row) => ({ x: column * 9, y: row * 4 })));

const glyph = computed(() => (card.archetype ? CARD_GLYPHS[card.archetype] : undefined));
const tag = computed(() => year.slice(-2));
</script>

<template>
  <div class="road-card-holder">
    <span class="road-card-tab" aria-hidden="true" />
    <figure class="road-card" role="img" :aria-label="card.label">
      <p class="road-card-print gl-font-monospace">{{ card.edition.toUpperCase() }}</p>
      <div class="road-card-panel">
        <div class="gl-flex gl-items-start gl-justify-between">
          <div class="road-card-barcode">
            <svg
              aria-hidden="true"
              :viewBox="`0 0 ${BARCODE_WIDTH} 20`"
              preserveAspectRatio="none"
              shape-rendering="crispEdges"
            >
              <rect v-for="bar in card.bars" :key="bar.x" :x="bar.x" y="0" :width="bar.width" height="20" fill="#fff" />
            </svg>
            <p class="gl-font-monospace">{{ card.digits }}</p>
          </div>
          <svg aria-hidden="true" class="road-card-ledger" viewBox="0 0 25 19" shape-rendering="crispEdges">
            <rect v-for="dash in LEDGER" :key="`${dash.x},${dash.y}`" :x="dash.x" :y="dash.y" width="7" height="2.4" />
          </svg>
        </div>
        <div class="road-card-name">
          <p class="road-card-handle" :style="{ fontSize: `${handleSize(card.handle)}cqw` }">
            {{ card.handle.toUpperCase() }}
          </p>
          <svg
            aria-hidden="true"
            class="road-card-tanuki"
            :viewBox="`${TANUKI_VIEW.x} ${TANUKI_VIEW.y} ${TANUKI_VIEW.width} ${TANUKI_VIEW.height}`"
          >
            <path fill="#fff" :d="TANUKI_PATH" />
          </svg>
          <svg aria-hidden="true" class="road-card-sparkle" viewBox="0 0 10 10">
            <path fill="#fff" d="M5 0L5.8 4.2L10 5L5.8 5.8L5 10L4.2 5.8L0 5L4.2 4.2Z" />
          </svg>
        </div>
        <div class="road-card-scene">
          <svg
            aria-hidden="true"
            :viewBox="`0 0 ${CARD_SCENE.width} ${CARD_SCENE.height}`"
            shape-rendering="crispEdges"
          >
            <path v-for="path in card.scene" :key="path.d.slice(0, 24)" :fill="css(path.ink)" :d="path.d" />
          </svg>
          <div v-if="card.kpi" class="road-card-kpi">
            <span class="road-card-kpi-tag gl-font-monospace">KPI<br />{{ tag }}</span>
            <b class="road-card-kpi-figure">{{ card.kpi.figure }}</b>
            <span class="road-card-kpi-label gl-font-monospace">{{ card.kpi.label.toUpperCase() }}</span>
          </div>
        </div>
        <div v-if="card.title" class="road-card-title">
          <span>{{ card.title.toUpperCase() }}</span>
          <svg v-if="glyph" aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3">
            <circle cx="10" cy="10" r="9.2" />
            <g transform="translate(10 10) scale(.62) translate(-10 -10)">
              <path v-for="d in glyph.paths" :key="d" :d="d" stroke-linejoin="round" />
              <circle v-for="[ cx, cy, r ] in glyph.circles ?? []" :key="`${cx},${cy}`" :cx="cx" :cy="cy" :r="r" />
            </g>
          </svg>
        </div>
        <dl v-if="card.stats.length" class="road-card-stats">
          <div v-for="stat in card.stats" :key="stat.label">
            <dt class="gl-font-monospace">{{ stat.label.toUpperCase() }}</dt>
            <dd>{{ stat.value.toUpperCase() }}</dd>
          </div>
        </dl>
      </div>
      <div class="road-card-foot">
        <p class="road-card-print gl-font-monospace">{{ card.serial }}</p>
        <span class="road-card-slot" />
      </div>
      <span class="road-card-notch" />
    </figure>
  </div>
</template>

<style scoped>
.road-card-holder {
  position: relative;
  width: 100%;
  max-width: 420px;
  container-type: inline-size;
}

.road-card {
  position: relative;
  margin: 0;
  padding: 5.5cqw 7cqw 0 7.5cqw;
  border-radius: 2.4cqw;
  background:
    repeating-conic-gradient(rgb(0 0 0 / 0.06) 0 25%, transparent 0 50%) 0 0 / 3px 3px,
    v-bind("INKS.card");
  box-shadow:
    inset 0 0 0 0.5cqw v-bind("INKS.edge"),
    0 30px 80px rgb(0 0 0 / 0.5);
  clip-path: polygon(0 0, 76% 0, 100% 11cqw, 100% 100%, 0 100%);
  color: #fff;
}

.road-card-tab {
  position: absolute;
  top: 34%;
  left: -2.2cqw;
  z-index: 1;
  width: 4.4cqw;
  height: 13cqw;
  border: 0.6cqw solid #1b1a22;
  border-radius: 1.2cqw;
  background: v-bind("INKS.orange");
  box-shadow: inset 1.1cqw 0 0 -0.4cqw rgb(0 0 0 / 0.35);
}

.road-card-notch {
  position: absolute;
  top: 37%;
  right: 0;
  width: 2.4cqw;
  height: 11cqw;
  background: #1b1a22;
}

.road-card-print {
  margin: 0 0 2.6cqw;
  color: v-bind("INKS.print");
  font-size: 2.1cqw;
  letter-spacing: 0.12em;
  white-space: nowrap;
}

.road-card-panel {
  padding: 3.6cqw 3.6cqw 2cqw;
  border: 0.8cqw solid #1b1a22;
  border-radius: 5cqw;
  background: v-bind("INKS.panel");
  box-shadow: 0 0 0 0.5cqw v-bind("INKS.edge");
}

.road-card-barcode svg {
  display: block;
  width: 47cqw;
  height: 5.6cqw;
}

.road-card-barcode p {
  margin: 0.8cqw 0 0;
  font-size: 1.9cqw;
  letter-spacing: 0.1em;
  white-space: pre;
}

.road-card-ledger {
  width: 15cqw;
  height: 7.4cqw;
  fill: #fff;
}

.road-card-name {
  display: flex;
  align-items: center;
  gap: 1.6cqw;
  margin: 1.2cqw 0 2cqw;
}

.road-card-handle {
  flex: 1;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  color: transparent;
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.01em;
  text-overflow: ellipsis;
  white-space: nowrap;
  -webkit-text-stroke: 0.28cqw v-bind("INKS.outline");
}

.road-card-tanuki {
  width: 7cqw;
  height: 7cqw;
}

.road-card-sparkle {
  width: 3.4cqw;
  height: 3.4cqw;
}

.road-card-scene {
  position: relative;
  border: 0.45cqw solid v-bind("INKS.rule");
}

.road-card-scene svg {
  display: block;
  width: 100%;
  height: auto;
}

.road-card-kpi {
  position: absolute;
  top: 2.4cqw;
  left: 2.4cqw;
  display: grid;
  grid-template-columns: auto auto;
  column-gap: 1.6cqw;
  align-items: start;
  padding: 1.2cqw 2cqw 1.4cqw;
  border-radius: 0.6cqw;
  background: v-bind("INKS.orange");
  color: #1b1a22;
}

.road-card-kpi-tag {
  font-size: 1.6cqw;
  line-height: 1.1;
  letter-spacing: 0.06em;
}

.road-card-kpi-figure {
  font-size: 7cqw;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.02em;
}

.road-card-kpi-label {
  grid-column: 1 / -1;
  margin-top: 0.8cqw;
  font-size: 1.85cqw;
  font-weight: 600;
  letter-spacing: 0.1em;
  white-space: nowrap;
}

.road-card-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2cqw;
  padding-top: 3.6cqw;
  font-size: 4.9cqw;
  font-weight: 700;
  letter-spacing: -0.01em;
  line-height: 1.1;
}

.road-card-title svg {
  flex: none;
  width: 6.6cqw;
  height: 6.6cqw;
}

.road-card-stats {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
  margin: 2.4cqw 0 0;
  border-top: 1px solid v-bind("INKS.rule");
}

.road-card-stats > div {
  display: flex;
  flex-direction: column-reverse;
  justify-content: flex-end;
  min-width: 0;
  padding: 2.2cqw 2cqw 1.4cqw;
  border-left: 1px solid v-bind("INKS.rule");
}

.road-card-stats > div:first-child {
  padding-left: 0;
  border-left: 0;
}

.road-card-stats dd {
  margin: 0;
  overflow: hidden;
  font-size: 4.6cqw;
  font-weight: 700;
  line-height: 1.1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.road-card-stats dt {
  margin-top: 1.2cqw;
  overflow: hidden;
  font-size: 1.75cqw;
  letter-spacing: 0.08em;
  white-space: nowrap;
}

.road-card-foot {
  display: flex;
  align-items: center;
  padding: 3cqw 0 3.6cqw;
}

.road-card-foot .road-card-print {
  margin: 0;
}

.road-card-slot {
  width: 40cqw;
  height: 3.4cqw;
  margin-left: 7cqw;
  border: 0.5cqw solid v-bind("INKS.print");
  border-radius: 99px;
}

@media (forced-colors: active) {
  .road-card {
    border: 1px solid CanvasText;
  }
}
</style>
