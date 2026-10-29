<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import NewStoryGround from '~/service/surface/NewStoryGround.vue';
import type { Gathering } from '~/service/surface/storyLights';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import RebasedButton from '../components/rebased/RebasedButton.vue';
import RebasedIcon from '../components/rebased/RebasedIcon.vue';
import { type ShownPhrase, shownCopy } from '../index/frames/frameCopy';
import RoadCard from '../index/frames/RoadCard.vue';
import { roadCard, yourCardCopy } from '../index/frames/yourCardFrame';
import { eyebrowOf, PARTS, type StoryFrame } from '../index/storyFrames';

const { frames } = defineProps<{ frames: readonly StoryFrame[] }>();

const emit = defineEmits<{ dashboard: [] }>();

const reduced = useReducedMotion();
const sections = useTemplateRef<HTMLElement[]>('sections');
const at = ref(0);

const two = (count: number) => String(count).padStart(2, '0');

const current = computed(() => frames[at.value]);

const hud = computed(() => {
  const frame = current.value;
  if (!frame || frame.kind === 'cover') return { label: '', figures: `-- / ${two(PARTS)}` };
  const [label, figures] = eyebrowOf(frame).split(/\s{2}/);
  return { label: label ?? '', figures: figures ?? '' };
});

const gathering = computed((): Gathering => {
  const frame = current.value;
  if (!frame || frame.kind === 'cover') return { kind: 'rest' };
  if (frame.kind === 'your-card') return { kind: 'whole', of: PARTS };
  const part = frame.part ?? PARTS;
  return { kind: 'sets', done: part, of: PARTS, held: false };
});

const lines = (frame: StoryFrame) => (frame.kind === 'copy' ? shownCopy(frame.copy) : undefined);

const YOUR_CARD = shownCopy(yourCardCopy());

const phraseText = (phrase: ShownPhrase) => (typeof phrase === 'string' ? phrase : phrase.text);

const go = (index: number) => {
  const target = sections.value?.[Math.max(0, Math.min(index, frames.length - 1))];
  target?.scrollIntoView({ behavior: reduced.value ? 'auto' : 'smooth', block: 'start' });
};

const key = (event: KeyboardEvent) => {
  if ((event.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable]')) return;
  if (event.key === 'ArrowDown' || event.key === 'PageDown') go(at.value + 1);
  else if (event.key === 'ArrowUp' || event.key === 'PageUp') go(at.value - 1);
  else return;
  event.preventDefault();
};

let watching: IntersectionObserver | undefined;

onMounted(() => {
  watching = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) at.value = Number((entry.target as HTMLElement).dataset.index);
      }
    },
    { rootMargin: '-45% 0px -45% 0px' },
  );
  for (const section of sections.value ?? []) watching.observe(section);
  window.addEventListener('keydown', key);
});

onUnmounted(() => {
  watching?.disconnect();
  window.removeEventListener('keydown', key);
});
</script>

<template>
  <div class="gl-dark-scope rb-surface scheme-dark">
    <NewStoryGround :gathering="gathering" mode="story" />
    <div class="rb-hud rb-hud-fixed">
      <p class="tl"><RebasedIcon name="tanuki" :size="24" />GitLab</p>
      <p class="tr" aria-hidden="true">
        {{ hud.label }}<b>{{ hud.figures }}</b>
      </p>
    </div>

    <section
      v-for="(frame, index) of frames"
      :key="frame.id"
      ref="sections"
      :data-index="index"
      :class="['rb-content', frame.kind === 'cover' ? 'signin' : 'gather', frame.kind === 'your-card' && 'card']"
    >
      <div v-if="frame.kind === 'cover'" class="copy">
        <h1 class="rb-cover">Build log <span>{{ frame.props.gitlabYear }}</span></h1>
        <p class="rb-sb">@{{ frame.props.username }}, let’s see where you went this year.</p>
        <p class="rb-note rb-press">Press <span aria-hidden="true">↓</span> to start</p>
      </div>

      <div v-else-if="frame.kind === 'copy'" class="copy">
        <h2 class="rb-hl">
          <template v-for="(phrase, n) in lines(frame)?.headline" :key="n">
            <template v-if="typeof phrase === 'string'">{{ phrase }}</template>
            <span v-else-if="phrase.dim" class="rb-dim">{{ phrase.text }}</span>
            <b v-else-if="phrase.key">{{ phrase.text }}</b>
            <template v-else>{{ phrase.text }}</template>
          </template>
        </h2>
        <p v-for="(clause, n) in lines(frame)?.body" :key="n" class="rb-sb">
          <template v-for="(phrase, m) in clause" :key="m">
            <template v-if="typeof phrase === 'string'">{{ phrase }}</template>
            <strong v-else>{{ phrase.text }}</strong>
          </template>
        </p>
      </div>

      <template v-else>
        <div class="copy">
          <h2 class="rb-hl">
            <template v-for="(phrase, n) in YOUR_CARD.headline" :key="n">
              <b v-if="typeof phrase !== 'string' && phrase.key">{{ phrase.text }}</b>
              <template v-else>{{ phraseText(phrase) }}</template>
            </template>
          </h2>
          <p v-for="(clause, n) in YOUR_CARD.body" :key="n" class="rb-sb">{{ clause.map(phraseText).join('') }}</p>
          <div class="rb-ask">
            <RebasedButton variant="confirm" @click="emit('dashboard')">Open my dashboard</RebasedButton>
            <RebasedButton category="tertiary" @click="go(0)">Replay <span aria-hidden="true">↑</span></RebasedButton>
          </div>
        </div>
        <div class="aside">
          <RoadCard
            :card="roadCard(frame.props.figures, frame.props.username, frame.props.gitlabYear)"
            :year="frame.props.gitlabYear"
          />
        </div>
      </template>
    </section>

    <nav class="rb-steps" aria-label="Story">
      <RebasedButton aria-label="Previous part" :disabled="at === 0" @click="go(at - 1)">
        <span aria-hidden="true">↑</span>
      </RebasedButton>
      <RebasedButton aria-label="Next part" :disabled="at === frames.length - 1" @click="go(at + 1)">
        <span aria-hidden="true">↓</span>
      </RebasedButton>
    </nav>
  </div>
</template>
