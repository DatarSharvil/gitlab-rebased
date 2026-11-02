<script setup lang="ts">
import { computed } from 'vue';
import { MONO } from '../palette';
import CardEmblem from './CardEmblem.vue';
import {
  CARD,
  handleSize,
  CARD_INKS as INKS,
  MONO_ADVANCE,
  type RoadCard,
  ringPlaces,
  STAMP,
  STAMP_WEAR,
  stampWords,
  TANUKI_PATH,
  TANUKI_VIEW,
} from './yourCardFrame';

const { card, year } = defineProps<{ card: RoadCard; year: string }>();

const words = computed(() => stampWords(year));
const centre = STAMP.view / 2;
const ring = computed(() => {
  const letters = [...words.value.ring];
  const places = ringPlaces(letters.map(() => STAMP.ring.size * MONO_ADVANCE));
  return letters.map((text, index) => ({ key: index, text, ...places[index] }));
});
const tanukiView = `${TANUKI_VIEW.x} ${TANUKI_VIEW.y} ${TANUKI_VIEW.width} ${TANUKI_VIEW.height}`;
</script>

<template>
  <div class="road-card-holder">
    <figure class="road-card" role="img" :aria-label="card.label">
      <div class="road-card-head gl-font-monospace">
        <span>BUILDER</span>
        <svg aria-hidden="true" :viewBox="tanukiView"><path :fill="INKS.text" :d="TANUKI_PATH" /></svg>
      </div>
      <div class="road-card-art">
        <CardEmblem v-if="card.archetype" class="road-card-emblem" :archetype="card.archetype" />
        <svg v-else aria-hidden="true" class="road-card-tanuki" :viewBox="tanukiView">
          <path :fill="INKS.text" :fill-opacity="CARD.art.faint" :d="TANUKI_PATH" />
        </svg>
        <svg aria-hidden="true" class="road-card-stamp" :viewBox="`0 0 ${STAMP.view} ${STAMP.view}`">
          <circle :cx="centre" :cy="centre" :r="STAMP.backing" :fill="INKS.backing" />
          <g fill="none" :stroke="INKS.stamp">
            <circle
              v-for="[ radius, line ] in STAMP.rings"
              :key="radius"
              :cx="centre"
              :cy="centre"
              :r="radius"
              :stroke-width="line"
            />
          </g>
          <g :fill="INKS.stamp" :font-family="MONO" text-anchor="middle">
            <text
              v-for="letter in ring"
              :key="letter.key"
              :transform="`translate(${letter.x} ${letter.y}) rotate(${letter.turn})`"
              :font-size="STAMP.ring.size"
            >
              {{ letter.text }}
            </text>
            <text :x="centre" :y="STAMP.middle.baseline" :font-size="STAMP.middle.size">{{ words.middle }}</text>
          </g>
          <path :d="STAMP_WEAR" :fill="INKS.backing" />
        </svg>
      </div>
      <p class="road-card-handle" :style="{ fontSize: `${handleSize(card.handle)}cqw` }">{{ card.handle }}</p>
      <p v-if="card.title" class="road-card-type gl-font-monospace">{{ card.title.toUpperCase() }}</p>
      <dl v-if="card.stats.length" class="road-card-stats">
        <div v-for="stat in card.stats" :key="stat.label">
          <dt class="gl-font-monospace">{{ stat.label }}</dt>
          <dd>{{ stat.value }}</dd>
        </div>
      </dl>
    </figure>
  </div>
</template>

<style scoped>
.road-card-holder {
  width: 100%;
  max-width: 420px;
  container-type: inline-size;
}

.road-card {
  margin: 0;
  padding: 4.4cqw;
  border: 1px solid v-bind("INKS.edge");
  border-radius: 4cqw;
  background: linear-gradient(
    165deg,
    v-bind("INKS.body[0][1]") 0%,
    v-bind("INKS.body[1][1]") 60%,
    v-bind("INKS.body[2][1]") 100%
  );
  box-shadow: 0 20px 6cqw rgb(0 0 0 / 0.55);
  color: v-bind("INKS.text");
}

.road-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 2.6cqw;
  color: v-bind("INKS.header");
  font-size: 2.7cqw;
  letter-spacing: 0.08em;
}

.road-card-head svg {
  width: 6.6cqw;
  height: 6.6cqw;
}

.road-card-art {
  position: relative;
  aspect-ratio: 1 / 0.82;
  border: 1px solid v-bind("INKS.artEdge");
  border-radius: 1.2cqw;
  background: v-bind("INKS.art");
}

.road-card-emblem {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.road-card-tanuki {
  position: absolute;
  inset: 30% 0;
  width: 100%;
  height: 40%;
}

.road-card-stamp {
  position: absolute;
  right: -1.5cqw;
  bottom: -8cqw;
  width: 27cqw;
  height: 27cqw;
  opacity: 0.95;
  transform: rotate(-8deg);
}

.road-card-handle {
  margin-top: 3.4cqw;
  margin-bottom: 0;
  padding-right: 25.5cqw;
  overflow: hidden;
  font-weight: 400;
  line-height: 1.15;
  letter-spacing: -0.03em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.road-card-type {
  margin-top: 1.2cqw;
  margin-bottom: 0;
  color: v-bind("INKS.type");
  font-size: 2.9cqw;
  letter-spacing: 0.1em;
  line-height: 1.2;
}

.road-card-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 2.6cqw 2cqw;
  margin-top: 3.2cqw;
  margin-bottom: 0;
}

.road-card-stats > div {
  display: flex;
  flex-direction: column-reverse;
  justify-content: flex-end;
  min-width: 0;
}

.road-card-stats dd {
  margin: 0;
  overflow: hidden;
  font-size: 6cqw;
  line-height: 1;
  white-space: nowrap;
}

.road-card-stats dt {
  margin-top: 0.8cqw;
  overflow: hidden;
  color: v-bind("INKS.label");
  font-size: 2.4cqw;
  font-weight: 400;
  line-height: 1.2;
  white-space: nowrap;
}

@media (forced-colors: active) {
  .road-card {
    border-color: CanvasText;
  }
}
</style>
