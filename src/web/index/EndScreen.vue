<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import { useCountUp } from '../components/countup/useCountUp';
import EnterBar from '../components/EnterBar.vue';
import { formatFigure } from '../components/figureFormat';
import { type MOMENTS, measure as measured } from '../components/measure';
import RebasedButton from '../components/rebased/RebasedButton.vue';
import RebasedIcon from '../components/rebased/RebasedIcon.vue';
import { ARCHETYPE_HOW, type ArchetypeKey } from './archetype';
import { archetypeFigures } from './archetypeCopy';
import { LOOKS } from './game/end/archetypeLooks';
import { bento } from './game/end/bento';
import { ART_WINDOW, artChips, cardDrawing, cardLabel } from './game/end/cardDrawing';
import { buildAt, CARD_MOTION, cardMoves, frameDue } from './game/end/cardMotion';
import type { Drawing } from './game/end/drawList';
import { emblemArt } from './game/end/emblemArt';
import { type EndCardSources, endCard, FIRST_PICKS, type StatKey, sampleCard, togglePick } from './game/end/endCard';
import { paintEndField } from './game/end/endField';
import { type NextContributorLevelSources, nextContributorLevel } from './game/end/nextContributorLevel';
import { canvasMeasure, paintDrawing } from './game/end/paintCard';
import {
  browserSaveDevice,
  browserShareDevice,
  cardFileName,
  copyLink,
  type Platform,
  postAddress,
  postText,
  type Shared,
  type SharedCard,
  saveCard,
  shareCard,
  sharedLink,
} from './game/end/sharing';
import GameLockup from './game/GameLockup.vue';
import './game/gameButtons.css';
import './game/gameTokens.css';
import { artBoxOf, privateArtChips, privateCardDrawing } from './game/end/privateCard.prototype';
import { eo } from './game/kitPalette';
import { COLLECTIBLES } from './game/level';
import { COLLAPSE } from './game/run';
import { screenRatio } from './game/view';
import type { Invitation } from './invitation';
import { cardFacts, FORK_HREF, type PrivateEnd } from './privateYear.prototype';

const {
  figures,
  username,
  year,
  got = 0,
  levels = 13,
  played = true,
  leaving = false,
  invitation = undefined,
  dashboardHref = undefined,
  privateYear = undefined,
} = defineProps<{
  figures: EndCardSources & NextContributorLevelSources;
  username: string;
  year: string;
  got?: number;
  levels?: number;
  played?: boolean;
  leaving?: boolean;
  invitation?: Invitation;
  dashboardHref?: string;
  privateYear?: PrivateEnd;
}>();

const emit = defineEmits<{ menu: [] }>();

const COUNT = { from: 830, each: 60, for: 600 } as const;
const FOCUS_AFTER = { full: 450, still: 50 } as const;
const FONTS = ['600 92px "GitLab Sans"', '500 110px "GitLab Sans"', '400 20px "GitLab Sans"', '500 16px "GitLab Mono"'];

const root = useTemplateRef<HTMLElement>('root');
const field = useTemplateRef<HTMLCanvasElement>('field');
const cardCanvas = useTemplateRef<HTMLCanvasElement>('cardCanvas');
const headline = useTemplateRef<HTMLElement>('headline');
const wrap = useTemplateRef<HTMLElement>('wrap');

const collapsePoint = () => {
  const card = wrap.value;
  if (!card) return undefined;
  card.scrollIntoView({ block: 'center', behavior: 'instant' });
  const { left, top, width, height } = card.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
};

defineExpose({ collapsePoint });
const live = useTemplateRef<HTMLCanvasElement>('live');

const card = computed(() => {
  const made = endCard(figures, username, year);
  return privateYear
    ? { ...made, tag: `Year ${privateYear.facts.yearWord}`, since: `since ${privateYear.facts.joinedShort}` }
    : made;
});
const facts = computed(() => (privateYear ? cardFacts(privateYear.facts) : []));
const artBox = computed(() => (privateYear ? artBoxOf(privateYear.card) : ART_WINDOW));
const livePosition = computed(() =>
  privateYear
    ? {
        left: `${(artBox.value.x / 900) * 100}%`,
        top: `${(artBox.value.y / 1240) * 100}%`,
        width: `${(artBox.value.size / 900) * 100}%`,
      }
    : CARD_MOTION.livePosition,
);
const drawingOf = (scale: number) =>
  privateYear
    ? privateCardDrawing(shown.value, facts.value, privateYear.card, measurer, scale)
    : cardDrawing(shown.value, picks.value, measurer, scale);
const nextContributorLevelLink = computed(() => nextContributorLevel(figures));
const picks = ref<StatKey[]>(privateYear ? [] : [...FIRST_PICKS]);
const viewing = ref<ArchetypeKey | null>(null);
const shown = computed(() => (viewing.value ? sampleCard(card.value, viewing.value) : card.value));
const yearFigures = computed(() => archetypeFigures(figures));
const tiles = computed(() =>
  bento({
    card: card.value,
    duo: figures.duoReviewedMRs,
    got: played ? got : undefined,
    collectibles: COLLECTIBLES.length,
  }),
);
const archOpen = ref(false);
const note = ref('');
const busy = ref(false);
const arrive = ref(false);
const on = ref(false);
const tilt = ref('');
const foil = ref({ x: '50%', y: '50%' });
const touched = ref(false);
const stage = ref<'still' | 'pre' | 'sweep'>('still');
const liveOn = ref(false);
const counted = useCountUp(
  () => (on.value ? tiles.value.map(({ value }) => (typeof value === 'number' ? value : 0)) : []),
  { delay: COUNT.from, stagger: COUNT.each, duration: COUNT.for, ease: eo },
);

const reduced = useReducedMotion();
let focusing = 0;
let ready = false;
let animating = 0;
let thumbing = 0;
let introducing = 0;
let introduced = false;
let onScreen = true;
let watcher: IntersectionObserver | undefined;

const canvasOf = (width: number, height: number) =>
  Object.assign(document.createElement('canvas'), { width: Math.max(1, width | 0), height: Math.max(1, height | 0) });

const measurer = canvasMeasure(canvasOf(1, 1).getContext('2d') as CanvasRenderingContext2D);

const scaleOfScreen = () => (screenRatio() > 1 ? 2 : 1);

const paintCard = () => {
  const canvas = cardCanvas.value;
  if (!canvas || !ready) return;
  paintDrawing(canvas, drawingOf(scaleOfScreen()), canvasOf);
};

const cardImage = () => {
  const canvas = canvasOf(1, 1);
  paintDrawing(canvas, drawingOf(2), canvasOf);
  return new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
};

const artDrawing = (key: (typeof LOOKS)[number]['key'], size: number, t: number, build?: number): Drawing => ({
  width: size,
  height: size,
  ops: [{ kind: 'raster', raster: emblemArt(key, size, t, build), x: 0, y: 0, w: size, h: size }],
});

/** One frame of the live layer: the art moving over the card's art window, its chips redrawn on top. */
const liveFrame = (canvas: HTMLCanvasElement, key: (typeof LOOKS)[number]['key'], t: number, build?: number) => {
  const size = CARD_MOTION.liveSize;
  const box = artBox.value;
  const k = size / box.size;
  const drawing = artDrawing(key, size, t, build);
  drawing.ops.push({
    kind: 'group',
    x: -box.x * k,
    y: -box.y * k,
    scale: k,
    ops: privateYear
      ? privateArtChips(shown.value, facts.value, privateYear.card, measurer, box)
      : artChips(shown.value, measurer, box.x, box.y, box.size),
  });
  paintDrawing(canvas, drawing, canvasOf);
};

const stopLive = () => {
  cancelAnimationFrame(animating);
  clearTimeout(introducing);
  liveOn.value = false;
};

/** The shimmer, then the emblem building itself on the live layer, which then keeps moving. */
const intro = (first: boolean) => {
  stopLive();
  const key = shown.value.archetype;
  if (!key || !cardMoves({ reduced: reduced.value, archetype: key })) {
    stage.value = 'still';
    return;
  }
  const run = () => {
    stage.value = 'pre';
    requestAnimationFrame(() => {
      stage.value = 'sweep';
      liveOn.value = true;
      const start = performance.now();
      let last = Number.NEGATIVE_INFINITY;
      const tick = (now: number) => {
        animating = requestAnimationFrame(tick);
        if (!frameDue({ now, last, hidden: document.hidden, onScreen })) return;
        last = now;
        if (live.value) liveFrame(live.value, key, now / 1000, buildAt(now - start));
      };
      animating = requestAnimationFrame(tick);
    });
  };
  if (first) introducing = window.setTimeout(run, CARD_MOTION.delay);
  else run();
};

const thumbs = () => [...(root.value?.querySelectorAll<HTMLCanvasElement>('.archrow canvas') ?? [])];

const paintThumbs = (t: number) =>
  thumbs().forEach((element, index) => {
    const look = LOOKS[index];
    if (look) paintDrawing(element, artDrawing(look.key, CARD_MOTION.thumbSize, t), canvasOf);
  });

const privateCopy = computed(() =>
  privateYear
    ? {
        headline: `Your ${privateYear.facts.ordinal} year.`,
        body:
          privateYear.fork === 'body'
            ? `Your ${year} work is in private projects, and Rebased reads public work only. This card holds what is yours anyway.`
            : `Your ${year} in one card: when you joined, your year on GitLab, and the award that came with it.`,
      }
    : undefined,
);

const copy = computed(() =>
  shown.value.sample
    ? {
        eyebrow: 'Sample imprint',
        headline: `A sample ${shown.value.role} card.`,
        body: 'Not yours, just to look at. Go back to see your own.',
        label: `A sample ${shown.value.role} card`,
      }
    : {
        eyebrow: played ? `Rebased ${year} · run complete` : `Rebased ${year}`,
        headline: privateCopy.value?.headline ?? 'What a year.',
        body: invitation
          ? `@${username}'s year in one card. Now play your own.`
          : (privateCopy.value?.body ??
            'This card is your year in one place. Share it with your team and show them what you grew.'),
        label: `${invitation ? `@${username}'s` : 'Your'} Rebased ${year} card: ${
          privateYear
            ? [
                shown.value.handle,
                `the ${shown.value.role}`,
                ...facts.value.map(({ label, value }) => `${label} ${value}`),
              ].join(', ')
            : cardLabel(shown.value, picks.value)
        }`,
      },
);

const shownValue = (index: number, value: number | string | undefined) =>
  typeof value === 'number' ? formatFigure(Math.round(counted.value[index] ?? value)) : value;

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

const sharedCard = (): SharedCard => ({
  card: card.value,
  picks: picks.value,
  href: window.location.href,
  visitor: invitation !== undefined,
});

const countShare = (method: (typeof MOMENTS.share.method)[number]) =>
  measured('share', { method, content_type: 'card' });

const noted = async (shared: Promise<Shared>) => {
  const { note, method } = await shared;
  if (method) countShare(method);
  return note;
};

const PLATFORMS: readonly { key: Platform; label: string }[] = [
  { key: 'linkedin', label: 'Post on LinkedIn' },
  { key: 'x', label: 'Post on X' },
];

const sharingOpen = ref(false);
const posts = computed(() =>
  sharingOpen.value
    ? PLATFORMS.map((platform) => ({ ...platform, href: postAddress(platform.key, sharedCard()) }))
    : [],
);

const sheetTakesTheCard = () => {
  if (!window.matchMedia('(pointer: coarse)').matches || typeof navigator.canShare !== 'function') return false;
  try {
    return navigator.canShare({ files: [new File([], 'card.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
};

const share = () => {
  if (!sheetTakesTheCard()) {
    sharingOpen.value = !sharingOpen.value;
    return;
  }
  return say(() =>
    noted(
      shareCard({
        device: browserShareDevice(),
        image: cardImage,
        year,
        text: postText(sharedCard()),
        url: sharedLink(window.location.href, year, 'share'),
      }),
    ),
  );
};

const copyTheLink = () => say(() => noted(copyLink(browserShareDevice(), sharedCard())));

const save = () => {
  countShare('download');
  return say(() => saveCard(browserSaveDevice(), cardImage, cardFileName(year, shown.value.handle)));
};

const tiltTo = (event: PointerEvent) => {
  const element = wrap.value;
  if (!element || reduced.value) return;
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
watch(shown, () => {
  if (introduced) intro(false);
});
watch(reduced, (still) => {
  if (!still) return;
  left();
  stopLive();
  cancelAnimationFrame(thumbing);
  stage.value = 'still';
});
watch(archOpen, async (open) => {
  cancelAnimationFrame(thumbing);
  if (!open) return;
  await nextTick();
  paintThumbs(1);
  if (reduced.value) return;
  let last = Number.NEGATIVE_INFINITY;
  const tick = (now: number) => {
    thumbing = requestAnimationFrame(tick);
    if (!frameDue({ now, last, hidden: document.hidden, onScreen: true, every: CARD_MOTION.thumbFrame })) return;
    last = now;
    paintThumbs(now / 1000 + 1);
  };
  thumbing = requestAnimationFrame(tick);
});

/** The card shimmers in once it is at least 45% on screen; the live layer pauses whenever it is off. */
const watchCard = () => {
  const element = wrap.value;
  if (!element || typeof IntersectionObserver === 'undefined') {
    introduced = true;
    intro(true);
    return;
  }
  watcher = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        onScreen = entry.isIntersecting;
        if (!introduced && entry.intersectionRatio >= CARD_MOTION.visible) {
          introduced = true;
          intro(true);
        }
      }
    },
    { threshold: [0, CARD_MOTION.visible] },
  );
  watcher.observe(element);
};

onMounted(async () => {
  paintField();
  window.addEventListener('resize', paintField);
  await fontsLoaded();
  ready = true;
  paintCard();
  if (cardMoves({ reduced: reduced.value, archetype: shown.value.archetype })) stage.value = 'pre';
  watchCard();
  arrive.value = !reduced.value;
  focusing = window.setTimeout(
    () => headline.value?.focus({ preventScroll: true }),
    reduced.value ? FOCUS_AFTER.still : FOCUS_AFTER.full,
  );
  requestAnimationFrame(() => {
    on.value = true;
  });
});

onUnmounted(() => {
  clearTimeout(focusing);
  window.removeEventListener('resize', paintField);
  stopLive();
  cancelAnimationFrame(thumbing);
  watcher?.disconnect();
});
</script>

<template>
  <section
    ref="root"
    :class="['end', 'game-tokens', { arrive, on, leaving }]"
    :style="{ '--collapse': `${COLLAPSE}s` }"
    :inert="leaving"
    aria-labelledby="endh"
  >
    <canvas ref="field" class="endbg" aria-hidden="true" />
    <div class="endchrome" aria-hidden="true">
      <span class="lk"><GameLockup /></span>
      <span v-if="played" class="fol">{{ levels }}<i> / {{ levels }}</i> · run complete</span>
    </div>
    <div class="ex">
      <div class="infocol">
        <p class="eyb">{{ copy.eyebrow }}</p>
        <h2 id="endh" ref="headline" tabindex="-1">{{ copy.headline }}</h2>
        <p class="body">{{ copy.body }}</p>
        <p v-if="privateYear?.fork === 'body'" class="body forkbody">
          Run Rebased in your own fork with <code>GITLAB_PRIVATE_WORK=true</code>, and your private work counts too.
          <RebasedButton class="glink" category="tertiary" :href="FORK_HREF" target="_blank" rel="noopener noreferrer">
            How to run your own
            <RebasedIcon name="external-link" :size="12" />
          </RebasedButton>
        </p>
        <p v-if="nextContributorLevelLink" class="nextcontributorlevel">
          <RebasedButton
            class="glink"
            category="tertiary"
            :href="nextContributorLevelLink.href"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ nextContributorLevelLink.text }}
            <RebasedIcon name="external-link" :size="12" />
          </RebasedButton>
        </p>
        <dl v-if="privateYear" class="facts">
          <div v-for="(fact, index) in facts" :key="fact.label" :style="{ '--i': index }">
            <dt class="lb">{{ fact.label }}</dt>
            <dd>{{ fact.value }}</dd>
          </div>
        </dl>
        <fieldset v-else class="bento" aria-label="Your year in numbers. Tap a tile to put it on the card.">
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
          <div :class="['tilt', stage]" :style="{ transform: tilt }">
            <canvas ref="cardCanvas" width="900" height="1240" role="img" :aria-label="copy.label" />
            <canvas
              ref="live"
              class="live"
              :width="CARD_MOTION.liveSize"
              :height="CARD_MOTION.liveSize"
              aria-hidden="true"
              :hidden="!liveOn"
              :style="livePosition"
            />
            <div class="foil" aria-hidden="true" :style="{ '--fx': foil.x, '--fy': foil.y }" />
          </div>
        </div>
        <p v-if="privateYear?.fork === 'under-card'" class="forknote">
          This card holds your public year. Your private work can be on it too: run Rebased in your own fork with
          <code>GITLAB_PRIVATE_WORK=true</code>.
          <a :href="FORK_HREF" target="_blank" rel="noopener noreferrer">How to run your own</a>
        </p>
      </div>
      <div class="actbar">
        <EnterBar
          v-if="invitation"
          class="actmain"
          :href="invitation.href"
          @click="measured('create_own', { placement: 'end' })"
        >
          Play your own
        </EnterBar>
        <EnterBar v-else class="actmain" :disabled="busy" :aria-expanded="sharingOpen" @click="share">
          Share your card
        </EnterBar>
        <div class="actlinks">
          <RebasedButton
            v-if="invitation"
            class="glink"
            category="tertiary"
            :disabled="busy"
            :aria-expanded="sharingOpen"
            @click="share"
          >
            Share this card
          </RebasedButton>
          <RebasedButton
            class="glink"
            category="tertiary"
            title="PNG, 900 by 1240 at 2x"
            :disabled="busy"
            @click="save"
          >
            Save image
          </RebasedButton>
          <RebasedButton
            v-if="privateYear?.fork === 'action'"
            class="glink"
            category="tertiary"
            :href="FORK_HREF"
            target="_blank"
            rel="noopener noreferrer"
            title="In your own fork, with GITLAB_PRIVATE_WORK=true"
          >
            Add your private work
            <RebasedIcon name="external-link" :size="12" />
          </RebasedButton>
          <RebasedButton
            v-if="!privateYear"
            class="glink"
            category="tertiary"
            :aria-expanded="archOpen"
            @click="toggleArchetypes"
          >
            All archetypes
          </RebasedButton>
          <RebasedButton class="glink" category="tertiary" @click="emit('menu')">Main menu</RebasedButton>
          <RebasedButton
            v-if="dashboardHref"
            class="glink"
            category="tertiary"
            :href="dashboardHref"
            @click="measured('dashboard_open', { content_type: 'dashboard' })"
          >
            Dashboard
          </RebasedButton>
          <small aria-live="polite">{{ note }}</small>
        </div>
        <small v-if="privateYear?.fork === 'action'" class="forkaction">
          Your {{ year }} work is in private projects. A fork of Rebased with GITLAB_PRIVATE_WORK=true reads it too.
        </small>
        <fieldset v-if="posts.length" class="sharepanel" aria-label="Share the card">
          <RebasedButton
            v-for="post in posts"
            :key="post.key"
            class="glink"
            category="tertiary"
            :href="post.href"
            target="_blank"
            rel="noopener noreferrer"
            @click="countShare(post.key)"
          >
            {{ post.label }}
          </RebasedButton>
          <RebasedButton class="glink" category="tertiary" :disabled="busy" @click="copyTheLink"
            >Copy link</RebasedButton
          >
          <small>To tag GitLab on LinkedIn, type @GitLab and pick it from the list.</small>
        </fieldset>
        <div v-if="archOpen" class="archpanel">
          <div class="archhead">
            <b>All six archetypes</b><span>{{ shown.sample ? 'previewing a sample card' : 'your card' }}</span>
            <RebasedButton v-if="shown.sample" class="glink" category="tertiary" @click="view(null)">
              Back to mine
            </RebasedButton>
          </div>
          <p class="archnote">Each year gets the archetype it stands out on most.</p>
          <ul class="archrow">
            <li v-for="look in LOOKS" :key="look.key">
              <RebasedButton :aria-pressed="look.key === shown.archetype" @click="view(look.key)">
                <canvas :width="CARD_MOTION.thumbSize" :height="CARD_MOTION.thumbSize" aria-hidden="true" />
                <span>{{ look.role }}{{ look.key === card.archetype ? ' (you)' : '' }}</span>
                <small class="archhow">{{ ARCHETYPE_HOW[look.key] }}</small>
                <small v-if="yearFigures?.[look.key]" class="archfig">{{ yearFigures[look.key] }}</small>
              </RebasedButton>
            </li>
          </ul>
          <details class="archwhy">
            <summary>How does this work?</summary>
            <p>
              We compare your year with a typical developer’s year. A typical developer reviews about one merge request
              for every one they open, merges something about every other day they’re active, and adds about two lines
              of code for every line they remove.
            </p>
            <p>
              Whatever stands out most in your year picks your archetype. Review three times more than you open, and
              you’re probably a Guardian.
            </p>
          </details>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.end {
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
  border: 0;
  border-radius: 4% / 2.9032%;
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.55);
}
.tilt.pre {
  opacity: 0;
}
.tilt::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 60%;
  pointer-events: none;
  opacity: 0;
  z-index: 3;
  mix-blend-mode: screen;
  background: linear-gradient(
    105deg,
    transparent 0,
    rgba(255, 255, 255, 0) 18%,
    rgba(255, 255, 255, 0.55) 46%,
    rgba(201, 190, 255, 0.5) 54%,
    transparent 82%
  );
  transform: translateX(-112%);
}
.tilt.sweep {
  animation: cmask 1.1s cubic-bezier(0.45, 0.05, 0.2, 1) backwards;
}
.tilt.sweep::after {
  animation: cband 1.1s cubic-bezier(0.45, 0.05, 0.2, 1) backwards;
}
.tilt canvas.live {
  position: absolute;
  height: auto;
  pointer-events: none;
  z-index: 1;
}
.tilt canvas.live[hidden] {
  display: none;
}
.end.leaving {
  pointer-events: none;
}
.end.leaving .endbg,
.end.leaving .endchrome,
.end.leaving .ex > :not(.cardcol) {
  opacity: 0;
  transition: opacity calc(var(--collapse) / 2) linear;
}
.end.leaving .cardwrap {
  animation: collapse var(--collapse) cubic-bezier(0.6, 0, 0.9, 0.4) forwards;
}
@keyframes collapse {
  to {
    transform: scale(0.02);
    filter: brightness(4);
  }
}
@keyframes cmask {
  from {
    mask: linear-gradient(105deg, #000 40%, transparent 60%) 100% 0 / 250% 100% no-repeat;
  }
  to {
    mask: linear-gradient(105deg, #000 40%, transparent 60%) 0 0 / 250% 100% no-repeat;
  }
}
@keyframes cband {
  from {
    opacity: 1;
    transform: translateX(-112%);
  }
  to {
    opacity: 1;
    transform: translateX(138%);
  }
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
.nextcontributorlevel {
  margin: -12px 0 28px;
}
.forkbody {
  color: var(--fg);
}
.forkbody .glink {
  margin-left: 4px;
}
code {
  font: 500 12px / 1 var(--f-mono);
  padding: 2px 5px;
  background: rgba(247, 247, 245, 0.1);
  color: var(--fg);
}
.facts {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1px;
  padding: 1px;
}
.facts > div {
  background: #0c0b10;
  box-shadow: 0 0 0 1px rgba(247, 247, 245, 0.14);
  padding: 16px;
  min-height: 120px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.facts dd {
  margin: 14px 0 0;
  font: 600 32px / 1.05 var(--f-sans);
  letter-spacing: -0.03em;
}
.forknote {
  margin: 20px 0 0;
  font: 500 12px / 1.6 var(--f-mono);
  letter-spacing: 0.02em;
  color: var(--fg2);
}
.forknote a {
  color: var(--fg);
}
.forkaction {
  flex-basis: 100%;
}
.bento {
  min-width: 0;
  margin: 0;
  border: 0;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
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
.bento > .fill {
  grid-column: span 2;
}
.bento > .full {
  grid-column: 1 / -1;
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
.actlinks {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 22px;
}
small {
  font: 500 10px / 1.5 var(--f-mono);
  letter-spacing: 0.1em;
  color: var(--fg2);
}
.sharepanel {
  flex-basis: 100%;
  min-width: 0;
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 22px;
  border: 1px solid rgba(247, 247, 245, 0.14);
  background: rgba(12, 11, 16, 0.92);
  padding: 16px;
}
.sharepanel small {
  flex-basis: 100%;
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
.archnote {
  margin: 0 0 12px;
  font: 400 12px / 1.4 var(--f-sans);
  color: var(--fg2);
}
.archhow {
  display: block;
  margin-top: 4px;
  font: 400 11px / 1.3 var(--f-sans);
  color: var(--fg2);
}
.archfig {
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
.end.arrive .eyb {
  animation: ecut 0.01s steps(1, end) 0.12s backwards;
}
.end.arrive h2 {
  animation: ecut 0.01s steps(1, end) 0.26s backwards;
}
.end.arrive .body,
.end.arrive .nextcontributorlevel {
  animation: ecut 0.01s steps(1, end) 0.4s backwards;
}
.end.arrive .bento > *,
.end.arrive .facts > * {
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
.end.arrive .actmain > :deep(*) {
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
@media (min-width: 861px) and (max-height: 860px) {
  .ex {
    margin-top: 24px;
    grid-template-columns: 1fr minmax(300px, min(420px, calc((90vh - 120px) * 900 / 1240)));
    row-gap: 24px;
  }
  .body,
  .nextcontributorlevel {
    margin-bottom: 20px;
  }
  .actbar {
    padding-top: 20px;
  }
}
@media (max-width: 860px) {
  .end {
    padding-inline: max(16px, var(--sl)) max(16px, var(--sr));
  }
  .endchrome {
    left: max(16px, var(--sl));
    right: max(16px, var(--sr));
  }
  .archrow {
    grid-template-columns: repeat(3, 1fr);
  }
  .ex {
    width: 100%;
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: "info" "card" "acts";
    gap: 28px;
  }
  .cardwrap {
    max-width: 340px;
    margin: 0 auto;
  }
  .bento {
    grid-template-columns: repeat(3, minmax(0, 1fr));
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
</style>
