<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { REDUCED_MOTION } from '../components/composables/useReducedMotion';
import { measure as measured } from '../components/measure';
import RebasedButton from '../components/rebased/RebasedButton.vue';
import type { ArchetypeKey } from './archetype';
import EnterMark from './game/EnterMark.vue';
import { bento } from './game/end/bento';
import { cardDrawing, cardLabel } from './game/end/cardDrawing';
import { type ArchetypeLook, cardPanel, cardPanelArgs, LOOKS } from './game/end/cardPanel';
import {
  cardLine,
  type EndCardSources,
  endCard,
  FIRST_PICKS,
  type StatKey,
  sampleCard,
  togglePick,
} from './game/end/endCard';
import { paintEndField } from './game/end/endField';
import { canvasMeasure, paintDrawing } from './game/end/paintCard';
import {
  browserSaveDevice,
  browserShareDevice,
  cardFileName,
  saveCard,
  shareableUrl,
  shareCard,
} from './game/end/sharing';
import GameLockup from './game/GameLockup.vue';
import { eo } from './game/kitPalette';
import { COLLECTIBLES } from './game/level';

const {
  figures,
  username,
  year,
  got = 0,
  levels = 13,
} = defineProps<{
  figures: EndCardSources;
  username: string;
  year: string;
  got?: number;
  levels?: number;
}>();

const emit = defineEmits<{ replay: [] }>();

const COUNT = { from: 830, each: 60, for: 600 } as const;
const FOCUS_AFTER = { full: 450, still: 50 } as const;
const FONTS = ['600 92px "GitLab Sans"', '500 110px "GitLab Sans"', '400 20px "GitLab Sans"', '500 16px "GitLab Mono"'];

const root = useTemplateRef<HTMLElement>('root');
const field = useTemplateRef<HTMLCanvasElement>('field');
const cardCanvas = useTemplateRef<HTMLCanvasElement>('cardCanvas');
const headline = useTemplateRef<HTMLElement>('headline');
const wrap = useTemplateRef<HTMLElement>('wrap');

const card = computed(() => endCard(figures, username, year));
const picks = ref<StatKey[]>([...FIRST_PICKS]);
const viewing = ref<ArchetypeKey | null>(null);
const shown = computed(() => (viewing.value ? sampleCard(card.value, viewing.value) : card.value));
const tiles = computed(() =>
  bento({ card: card.value, duo: figures.duoReviewedMRs, got, collectibles: COLLECTIBLES.length }),
);
const counted = ref<number[]>([]);
const archOpen = ref(false);
const note = ref('');
const busy = ref(false);
const arrive = ref(false);
const on = ref(false);
const tilt = ref('');
const foil = ref({ x: '50%', y: '50%' });
const touched = ref(false);

let still = false;
let counting = 0;
let focusing = 0;
let ready = false;

const canvasOf = (width: number, height: number) =>
  Object.assign(document.createElement('canvas'), { width: Math.max(1, width | 0), height: Math.max(1, height | 0) });

const measurer = canvasMeasure(canvasOf(1, 1).getContext('2d') as CanvasRenderingContext2D);

const scaleOfScreen = () => ((window.devicePixelRatio || 1) > 1 ? 2 : 1);

const paintCard = () => {
  const canvas = cardCanvas.value;
  if (!canvas || !ready) return;
  paintDrawing(canvas, cardDrawing(shown.value, picks.value, measurer, scaleOfScreen()), canvasOf);
};

const cardImage = () => {
  const canvas = canvasOf(1, 1);
  paintDrawing(canvas, cardDrawing(shown.value, picks.value, measurer, 2), canvasOf);
  return new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
};

const thumb = (element: unknown, look: ArchetypeLook) => {
  if (!(element instanceof HTMLCanvasElement) || !ready) return;
  const drawing = {
    width: 140,
    height: 140,
    ops: [cardPanel(0, 0, 140, cardPanelArgs(look, card.value.monthly, card.value.changes))],
  };
  paintDrawing(element, drawing, canvasOf);
};

const copy = computed(() =>
  shown.value.sample
    ? {
        eyebrow: 'Sample imprint',
        headline: `A sample ${shown.value.role} card.`,
        body: 'Not yours, just to look at. Go back to see your own.',
        label: `A sample ${shown.value.role} card`,
      }
    : {
        eyebrow: `Rebased ${year} · run complete`,
        headline: 'What a year.',
        body: 'This card is your year in one place. Share it with your team and show them what you grew.',
        label: `Your Rebased ${year} card: ${cardLabel(shown.value, picks.value)}`,
      },
);

const shownValue = (index: number, value: number | string | undefined) =>
  typeof value === 'number' ? (counted.value[index] ?? value).toLocaleString('en-US') : value;

const countUp = () => {
  const values = tiles.value.map(({ value }) => (typeof value === 'number' ? value : 0));
  if (still) return;
  const t0 = performance.now();
  const tick = () => {
    const now = performance.now();
    let live = false;
    counted.value = values.map((n, i) => {
      const u = Math.min(1, Math.max(0, (now - (t0 + COUNT.from + i * COUNT.each)) / COUNT.for));
      if (u < 1) live = true;
      return Math.round(n * eo(u));
    });
    if (live) counting = requestAnimationFrame(tick);
  };
  tick();
};

const pick = (key: StatKey) => {
  picks.value = togglePick(picks.value, key);
};

const view = (key: ArchetypeKey | null) => {
  viewing.value = key === card.value.archetype ? null : key;
};

const toggleArchetypes = () => {
  archOpen.value = !archOpen.value;
};

const say = async (action: () => Promise<string>) => {
  if (busy.value) return;
  busy.value = true;
  try {
    note.value = await action();
  } finally {
    busy.value = false;
  }
};

const share = () =>
  say(async () => {
    const said = await shareCard({
      device: browserShareDevice(),
      image: cardImage,
      year,
      text: cardLine(card.value, picks.value),
      url: shareableUrl(window.location.href),
    });
    if (said === 'Shared.' || said.startsWith('Shared the'))
      measured('share', { method: 'native', content_type: 'card' });
    else if (said.startsWith('Copied')) measured('share', { method: 'copy', content_type: 'card' });
    return said;
  });

const save = () => say(() => saveCard(browserSaveDevice(), cardImage, cardFileName(year, shown.value.handle)));

const tiltTo = (event: PointerEvent) => {
  const element = wrap.value;
  if (!element || still) return;
  const r = element.getBoundingClientRect();
  const px = (event.clientX - r.left) / r.width;
  const py = (event.clientY - r.top) / r.height;
  tilt.value = `rotateY(${(px - 0.5) * 12}deg) rotateX(${(0.5 - py) * 12}deg)`;
  foil.value = { x: `${px * 100}%`, y: `${py * 100}%` };
};

const pressed = (event: PointerEvent) => {
  touched.value = true;
  tiltTo(event);
};

const left = () => {
  tilt.value = '';
  touched.value = false;
};

const lifted = () => {
  window.setTimeout(left, 900);
};

const paintField = () => {
  const element = field.value;
  if (element) paintEndField(element, window.innerWidth, window.innerHeight);
};

const fontsLoaded = async () => {
  try {
    await Promise.all(FONTS.map((font) => document.fonts.load(font)));
  } catch {}
};

watch([shown, picks], paintCard);
watch(archOpen, async (open) => {
  if (open) {
    await nextTick();
    root.value?.querySelectorAll<HTMLCanvasElement>('.archrow canvas').forEach((element, index) => {
      const look = LOOKS[index];
      if (look) thumb(element, look);
    });
  }
});

onMounted(async () => {
  still = window.matchMedia(REDUCED_MOTION).matches;
  paintField();
  window.addEventListener('resize', paintField);
  await fontsLoaded();
  ready = true;
  paintCard();
  arrive.value = !still;
  focusing = window.setTimeout(
    () => headline.value?.focus({ preventScroll: true }),
    still ? FOCUS_AFTER.still : FOCUS_AFTER.full,
  );
  requestAnimationFrame(() => {
    on.value = true;
    countUp();
  });
});

onUnmounted(() => {
  cancelAnimationFrame(counting);
  clearTimeout(focusing);
  window.removeEventListener('resize', paintField);
});
</script>

<template>
  <section ref="root" :class="['end', { arrive, on }]" aria-labelledby="endh">
    <canvas ref="field" class="endbg" aria-hidden="true" />
    <div class="endchrome" aria-hidden="true">
      <span class="lk"><GameLockup /></span>
      <span class="fol">{{ levels }}<i> / {{ levels }}</i> · run complete</span>
    </div>
    <div class="ex">
      <div class="infocol">
        <p class="eyb">{{ copy.eyebrow }}</p>
        <h2 id="endh" ref="headline" tabindex="-1">{{ copy.headline }}</h2>
        <p class="body">{{ copy.body }}</p>
        <fieldset class="bento" aria-label="Your year in numbers. Tap a tile to put it on the card.">
          <template v-for="(tile, index) in tiles" :key="tile.label">
            <div v-if="tile.months" class="wide m" :style="{ '--i': index, '--heat': tile.heat }">
              <span class="lb">{{ tile.label }}</span>
              <div class="months" aria-hidden="true">
                <i
                  v-for="(height, month) in tile.months.heights"
                  :key="month"
                  :class="{ pk: month === tile.months.peak }"
                  :style="{ height: `${height}%` }"
                />
              </div>
            </div>
            <RebasedButton
              v-else-if="tile.key"
              :class="['tile', tile.size]"
              :aria-pressed="picks.includes(tile.key)"
              :style="{ '--i': index, '--heat': tile.heat }"
              @click="tile.key && pick(tile.key)"
            >
              <i class="mk" aria-hidden="true" />
              <span class="lb">{{ tile.label }}</span>
              <b>{{ shownValue(index, tile.value) }}</b>
              <span class="bar" aria-hidden="true"><i :style="{ width: `${Math.round(tile.ratio * 100)}%` }" /></span>
            </RebasedButton>
            <div v-else :class="tile.size" :style="{ '--i': index, '--heat': tile.heat }">
              <span class="lb">{{ tile.label }}</span>
              <b>{{ shownValue(index, tile.value) }}</b>
              <span class="bar" aria-hidden="true"><i :style="{ width: `${Math.round(tile.ratio * 100)}%` }" /></span>
            </div>
          </template>
        </fieldset>
      </div>
      <div class="cardcol">
        <div
          ref="wrap"
          :class="['cardwrap', { touch: touched }]"
          @pointermove="tiltTo"
          @pointerdown="pressed"
          @pointerleave="left"
          @pointerup="lifted"
        >
          <div class="tilt" :style="{ transform: tilt }">
            <canvas ref="cardCanvas" width="900" height="1240" role="img" :aria-label="copy.label" />
            <div class="foil" aria-hidden="true" :style="{ '--fx': foil.x, '--fy': foil.y }" />
          </div>
        </div>
      </div>
      <div class="actbar">
        <RebasedButton class="gbar actmain" :disabled="busy" @click="share">
          <span class="gbart">Share your card</span><span class="gkey" aria-hidden="true"><EnterMark /></span>
        </RebasedButton>
        <div class="actlinks">
          <RebasedButton
            class="glink"
            category="tertiary"
            title="PNG, 900 by 1240 at 2x"
            :disabled="busy"
            @click="save"
          >
            Save image
          </RebasedButton>
          <RebasedButton class="glink" category="tertiary" :aria-expanded="archOpen" @click="toggleArchetypes">
            All archetypes
          </RebasedButton>
          <RebasedButton class="glink" category="tertiary" title="R restarts at any time" @click="emit('replay')">
            Run again
          </RebasedButton>
          <small aria-live="polite">{{ note }}</small>
        </div>
        <div v-if="archOpen" class="archpanel">
          <div class="archhead">
            <b>All six archetypes</b><span>{{ shown.sample ? 'previewing a sample card' : 'your card' }}</span>
            <RebasedButton v-if="shown.sample" class="glink" category="tertiary" @click="view(null)">
              Back to mine
            </RebasedButton>
          </div>
          <ul class="archrow">
            <li v-for="look in LOOKS" :key="look.key">
              <RebasedButton :aria-pressed="look.key === (shown.archetype ?? 'guardian')" @click="view(look.key)">
                <canvas width="140" height="140" aria-hidden="true" />
                <span>{{ look.role }}{{ look.key === card.archetype ? ' (you)' : '' }}</span>
              </RebasedButton>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.end {
  --fg: #f7f7f5;
  --fg2: rgba(247, 247, 245, 0.62);
  --f-sans: "GitLab Sans", "Inter", ui-sans-serif, system-ui, sans-serif;
  --f-mono: "GitLab Mono", "JetBrains Mono", ui-monospace, monospace;
  --st: env(safe-area-inset-top, 0px);
  --sl: env(safe-area-inset-left, 0px);
  --sr: env(safe-area-inset-right, 0px);
  position: absolute;
  inset: 0;
  z-index: 8;
  display: grid;
  place-items: center;
  align-items: start;
  overflow: auto;
  padding: 5vh 24px;
  background: #050408;
  opacity: 0;
  color: var(--fg);
}
.endbg {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
}
.endchrome {
  position: absolute;
  left: max(24px, var(--sl));
  right: max(24px, var(--sr));
  top: calc(24px + var(--st));
  display: flex;
  justify-content: space-between;
  align-items: center;
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  color: var(--fg);
}
.endchrome i {
  font-style: normal;
  color: var(--fg2);
}
.endchrome .lk {
  display: block;
  height: 20px;
}
.end.on {
  opacity: 1;
}
.ex {
  position: relative;
  margin-top: 48px;
  width: min(94vw, 1120px);
  display: grid;
  grid-template-columns: 1fr minmax(300px, 420px);
  grid-template-areas: "info card" "acts acts";
  gap: 40px 56px;
  align-items: start;
}
.infocol {
  grid-area: info;
  min-width: 0;
}
.cardcol {
  grid-area: card;
}
.actbar {
  grid-area: acts;
}
.cardwrap {
  position: relative;
  perspective: 1100px;
}
.tilt {
  position: relative;
  transform-style: preserve-3d;
  transition: transform 0.12s ease-out;
  overflow: hidden;
  border: 1px solid rgba(247, 247, 245, 0.14);
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.55);
}
.tilt canvas {
  display: block;
  width: 100%;
  height: auto;
}
.foil {
  position: absolute;
  inset: 0;
  pointer-events: none;
  mix-blend-mode: screen;
  opacity: 0;
  background: linear-gradient(
    115deg,
    transparent 30%,
    rgba(110, 116, 216, 0.35) 44%,
    rgba(201, 122, 168, 0.35) 50%,
    rgba(240, 176, 80, 0.3) 56%,
    transparent 70%
  );
  background-size: 220% 220%;
  background-position: var(--fx, 50%) var(--fy, 50%);
}
.cardwrap:hover .foil,
.cardwrap.touch .foil {
  opacity: 1;
}
.eyb {
  margin: 0 0 14px;
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  color: var(--fg2);
}
h2 {
  margin: 0 0 14px;
  font: 600 clamp(40px, 5.2vw, 84px) / 0.94 var(--f-sans);
  letter-spacing: -0.045em;
  text-wrap: balance;
  outline: none;
}
.body {
  margin: 0 0 28px;
  font: 500 13px / 1.6 var(--f-mono);
  color: var(--fg2);
  max-width: 46ch;
  letter-spacing: 0.02em;
}
.bento {
  min-width: 0;
  margin: 0;
  border: 0;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  grid-auto-rows: minmax(92px, auto);
  grid-auto-flow: dense;
  gap: 1px;
  padding: 1px;
}
.bento > * {
  position: relative;
  background: #0c0b10;
  box-shadow: 0 0 0 1px rgba(247, 247, 245, 0.14);
  padding: 12px 12px 10px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: space-between;
  gap: 0;
  min-width: 0;
  min-height: 0;
  height: auto;
  text-align: left;
  white-space: normal;
  color: var(--fg);
  border: 0;
  border-radius: 0;
  font: inherit;
  margin: 0;
}
.bento > .l {
  grid-column: span 2;
  grid-row: span 2;
  padding: 16px;
}
.bento > .m {
  grid-column: span 2;
}
.bento > .wide {
  grid-column: span 3;
}
.lb {
  font: 500 10px / 1.3 var(--f-mono);
  letter-spacing: 0.06em;
  color: var(--fg2);
  display: block;
}
.bento b {
  display: block;
  font: 600 28px / 1 var(--f-sans);
  letter-spacing: -0.03em;
  margin: 14px 0 10px;
  font-variant-numeric: tabular-nums;
}
.bento > .l b {
  font-size: clamp(48px, 5vw, 72px);
  margin-top: 22px;
}
.bento > .m b {
  font-size: 40px;
}
.bar {
  position: relative;
  display: block;
  height: 4px;
  background: rgba(247, 247, 245, 0.1);
  overflow: visible;
}
.bar i {
  position: absolute;
  left: 0;
  top: 0;
  height: 100%;
  background: var(--heat);
}
.bar i::after {
  content: "";
  position: absolute;
  left: 100%;
  top: 0;
  width: 12px;
  height: 100%;
  background: repeating-conic-gradient(var(--heat) 0 25%, transparent 0 50%) 0 0 / 4px 4px;
}
.months {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 34px;
  margin-top: 8px;
}
.months i {
  flex: 1;
  background: var(--heat);
  opacity: 0.55;
  min-height: 2px;
}
.months i.pk {
  opacity: 1;
  background: var(--fg);
}
.bento .tile {
  cursor: pointer;
}
.bento .tile:hover {
  background: #131218;
}
.bento .tile:focus-visible {
  outline: 2px solid var(--fg);
  outline-offset: -2px;
}
.mk {
  position: absolute;
  right: 10px;
  top: 10px;
  width: 9px;
  height: 9px;
  border: 1px solid rgba(247, 247, 245, 0.35);
}
.tile[aria-pressed="true"] .mk {
  background: var(--fg);
  border-color: var(--fg);
}
.bento .tile[aria-pressed="true"] {
  box-shadow:
    0 0 0 1px rgba(247, 247, 245, 0.14),
    inset 0 0 0 1px var(--fg);
}
.tile .lb {
  padding-right: 18px;
}
.actbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px 28px;
  padding-top: 28px;
  border-top: 1px solid rgba(247, 247, 245, 0.14);
}
.actmain {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: min(100%, 360px);
  height: 48px;
  padding: 0 48px 0 24px;
  border: 0;
  border-radius: 0;
  background: var(--fg);
  color: #18171d;
  font: 500 14px / 1.5 var(--f-sans);
  cursor: pointer;
}
.actmain:hover {
  background: #fff;
  color: #18171d;
}
.actmain:focus-visible {
  outline: 2px solid var(--fg);
  outline-offset: 2px;
}
.gkey {
  position: absolute;
  right: 0;
  top: 0;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  background: #18171d;
}
.gkey::before {
  content: "";
  grid-area: 1 / 1;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--fg);
}
.gkey :deep(svg) {
  grid-area: 1 / 1;
  color: #18171d;
  position: relative;
  z-index: 1;
}
.actlinks {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 22px;
}
.glink {
  position: static;
  min-height: 0;
  min-width: 0;
  margin: 0;
  padding: 0;
  background: none;
  border: 0;
  border-radius: 0;
  color: var(--fg2);
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.04em;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.glink:hover {
  background: none;
  color: var(--fg);
}
.glink:focus-visible {
  outline: 2px solid var(--fg);
  outline-offset: 3px;
}
small {
  font: 500 10px / 1.5 var(--f-mono);
  letter-spacing: 0.1em;
  color: var(--fg2);
}
.archpanel {
  flex-basis: 100%;
  border: 1px solid rgba(247, 247, 245, 0.14);
  background: rgba(12, 11, 16, 0.92);
  padding: 16px;
  margin: 4px 0 0;
}
.archhead {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 12px;
}
.archhead b {
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.08em;
}
.archhead span {
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.1em;
  color: var(--fg2);
  margin-left: auto;
}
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
.archrow li > *:focus-visible {
  outline: 2px solid var(--fg);
  outline-offset: 2px;
}
.end.arrive .eyb {
  animation: ecut 0.01s steps(1, end) 0.12s backwards;
}
.end.arrive h2 {
  animation: ecut 0.01s steps(1, end) 0.26s backwards;
}
.end.arrive .body {
  animation: ecut 0.01s steps(1, end) 0.4s backwards;
}
.cardwrap::before {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  width: 9px;
  height: 9px;
  margin: -4px 0 0 -4px;
  background: #f7f7f5;
  opacity: 0;
  pointer-events: none;
  z-index: 2;
}
.end.arrive .cardwrap::before {
  animation:
    epoint 0.01s steps(1, end) 0.2s backwards,
    ecut 0.01s steps(1, end) 0.5s reverse backwards;
}
.end.arrive .tilt {
  animation: ecard 0.36s steps(1, end) 0.34s backwards;
}
.end.arrive .bento > * {
  animation: etile 0.28s steps(1, end) backwards;
  animation-delay: calc(0.62s + var(--i, 0) * 0.06s);
}
.end.arrive .bento > * > * {
  animation: ecut 0.01s steps(1, end) backwards;
  animation-delay: calc(0.83s + var(--i, 0) * 0.06s);
}
.end.arrive .actbar {
  animation: ecut 0.01s steps(1, end) 1.25s backwards;
}
.actmain::before {
  content: "";
  position: absolute;
  inset: -1px;
  z-index: 2;
  opacity: 0;
  pointer-events: none;
}
.end.arrive .actmain {
  animation: ebar 0.28s steps(1, end) 1.25s backwards;
}
.end.arrive .actmain::before {
  animation: ebarover 0.28s steps(1, end) 1.25s backwards;
}
.end.arrive .actmain > * {
  animation: ecut 0.01s steps(1, end) 1.46s backwards;
}
.end.arrive .actlinks > * {
  animation: ecut 0.01s steps(1, end) 1.56s backwards;
}
@keyframes ecut {
  0% {
    visibility: hidden;
  }
  100% {
    visibility: visible;
  }
}
@keyframes epoint {
  0% {
    opacity: 0;
  }
  10%,
  100% {
    opacity: 1;
  }
}
@keyframes ecard {
  0% {
    clip-path: inset(50% 50% 50% 50%);
  }
  25% {
    clip-path: inset(46% 46% 46% 46%);
  }
  50% {
    clip-path: inset(34% 34% 34% 34%);
  }
  75% {
    clip-path: inset(14% 14% 14% 14%);
  }
  100% {
    clip-path: inset(0 0 0 0);
  }
}
@keyframes etile {
  0% {
    clip-path: inset(0 0 100% 0);
  }
  25% {
    clip-path: inset(0 0 calc(100% - 1px) 0);
    background: #f7f7f5;
  }
  50% {
    clip-path: none;
    background: transparent;
    box-shadow: inset 0 0 0 1px #f7f7f5;
  }
  75%,
  100% {
    clip-path: none;
    background: #0c0b10;
    box-shadow: 0 0 0 1px rgba(247, 247, 245, 0.14);
  }
}
@keyframes ebar {
  0% {
    clip-path: inset(0 0 100% 0);
  }
  25% {
    clip-path: inset(0 0 calc(100% - 1px) 0);
  }
  50%,
  100% {
    clip-path: none;
  }
}
@keyframes ebarover {
  0%,
  25% {
    opacity: 1;
    background: #f7f7f5;
  }
  50% {
    opacity: 1;
    background: #050408;
    box-shadow: inset 0 0 0 1px #f7f7f5;
  }
  75%,
  100% {
    opacity: 0;
  }
}
@media (max-width: 860px) {
  .archrow {
    grid-template-columns: repeat(3, 1fr);
  }
  .ex {
    grid-template-columns: 1fr;
    grid-template-areas: "info" "card" "acts";
    gap: 28px;
  }
  .cardwrap {
    max-width: 340px;
    margin: 0 auto;
  }
  .bento {
    grid-template-columns: repeat(3, 1fr);
  }
  .bento > .l {
    grid-column: span 2;
  }
  .bento > .wide {
    grid-column: span 3;
  }
  .bento > .l b {
    font-size: 44px;
  }
}
@media (pointer: coarse) {
  .glink {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
  }
}
</style>
