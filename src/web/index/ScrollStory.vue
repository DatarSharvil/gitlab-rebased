<script lang="ts">
export let scrollTriggerDisabled = false;
</script>

<script setup lang="ts">
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { type Component, computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import RebasedButton from '../components/rebased/RebasedButton.vue';
import BlankPageFrame from './frames/BlankPageFrame.vue';
import CoverFrame from './frames/CoverFrame.vue';
import FinaleFrame from './frames/FinaleFrame.vue';
import { shownProgress } from './frames/frameProgress';
import LiftedFrame from './frames/LiftedFrame.vue';
import MultiplyFrame from './frames/MultiplyFrame.vue';
import PersonalBestsFrame from './frames/PersonalBestsFrame.vue';
import ReachFrame from './frames/ReachFrame.vue';
import RhythmFrame from './frames/RhythmFrame.vue';
import TogetherFrame from './frames/TogetherFrame.vue';
import YourCardFrame from './frames/YourCardFrame.vue';
import YourMarkFrame from './frames/YourMarkFrame.vue';
import { STORY_INKS } from './palette';
import StoryGround from './StoryGround.vue';
import StoryStage from './StoryStage.vue';
import { currentFrame, frameSection, SCRUB } from './scrollStory';
import { LEAD_IN, stageAt } from './stage';
import type { FrameComponent, StoryFrame } from './storyFrames';
import { announcement, easeInOut, glideDuration, haltsGlide, stepFor, tickFor } from './storySteps';

const { frames } = defineProps<{ frames: readonly StoryFrame[] }>();

gsap.registerPlugin(ScrollTrigger);

const COMPONENTS: Record<FrameComponent, Component> = {
  CoverFrame,
  BlankPageFrame,
  MultiplyFrame,
  ReachFrame,
  RhythmFrame,
  LiftedFrame,
  TogetherFrame,
  PersonalBestsFrame,
  YourMarkFrame,
  FinaleFrame,
  YourCardFrame,
};

const reduced = useReducedMotion();
const progress = ref<number[]>([]);
const page = ref(0);
const current = ref(0);
const stage = ref({ frame: 0, progress: 0 });
const stages = computed(() => frames.map((frame) => frame.stage));
const root = useTemplateRef<HTMLElement>('root');
let context: gsap.Context | undefined;
let triggers: (ScrollTrigger | undefined)[] = [];
let pageTrigger: ScrollTrigger | undefined;
const scrubbed = { scroll: 0 };

const bindings = (frame: StoryFrame, index: number) => ({
  ...frame.props,
  progress: shownProgress(progress.value[index] ?? 0, reduced.value),
});

const update = () => ScrollTrigger.update();

const sections = () => gsap.utils.toArray<HTMLElement>('[data-frame]', root.value);

const stretches = () =>
  triggers.map((trigger) => ({
    start: Math.max(0, (trigger?.start ?? 0) - LEAD_IN * window.innerHeight),
    end: trigger?.end ?? 0,
  }));

const follow = () => {
  const start = pageTrigger?.start ?? 0;
  const scroll = reduced.value
    ? (pageTrigger?.scroll() ?? 0)
    : start + scrubbed.scroll * ((pageTrigger?.end ?? 0) - start);
  const at = stageAt(scroll, stretches());
  if (at.frame !== stage.value.frame || at.progress !== stage.value.progress) stage.value = at;
};

watch(reduced, follow);

const ticks = useTemplateRef<InstanceType<typeof RebasedButton>[]>('ticks');
const said = ref('');
let glide = 0;
let aim: number | undefined;

const stopGlide = () => {
  cancelAnimationFrame(glide);
  glide = 0;
  aim = undefined;
};

const glideTo = (y: number, index: number) => {
  stopGlide();
  const body = document.body;
  const from = body.scrollTop;
  const distance = y - from;
  if (reduced.value || Math.abs(distance) < 4) {
    body.scrollTop = y;
    current.value = index;
    return;
  }
  const duration = glideDuration(distance);
  const start = performance.now();
  const frame = (now: number) => {
    const done = Math.min((now - start) / duration, 1);
    body.scrollTop = from + distance * easeInOut(done);
    if (done < 1) glide = requestAnimationFrame(frame);
    else stopGlide();
  };
  glide = requestAnimationFrame(frame);
  aim = index;
};

const headingOf = (section: HTMLElement | undefined) =>
  section?.querySelector<HTMLElement>('h1, h2, h3') ??
  section?.querySelector<HTMLElement>(':scope > .gl-sticky') ??
  undefined;

const goTo = (index: number, keyboard: boolean) => {
  const landing = root.value?.querySelectorAll<HTMLElement>('[data-landing]')[index];
  if (!landing) return;
  const body = document.body;
  glideTo(landing.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop, index);
  if (!keyboard) return;
  const heading = headingOf(sections()[index]);
  heading?.setAttribute('tabindex', '-1');
  heading?.focus({ preventScroll: true });
  const frame = frames[index];
  if (frame) said.value = announcement(index, frames.length, frame.label, heading?.textContent ?? '');
};

const moveTick = (event: KeyboardEvent, index: number) => {
  const next = tickFor(event.key, index, frames.length);
  if (next === undefined) return;
  event.preventDefault();
  ticks.value?.[next]?.$el.focus();
};

const step = (event: KeyboardEvent) => {
  if (event.defaultPrevented) return;
  if (haltsGlide(event.key)) stopGlide();
  const target = event.target instanceof Element ? event.target.tagName : '';
  const editable = event.target instanceof HTMLElement && event.target.isContentEditable;
  const modified = event.altKey || event.ctrlKey || event.metaKey;
  const next = stepFor({ key: event.key, modified, target, editable }, aim ?? current.value, frames.length);
  if (next === undefined) return;
  event.preventDefault();
  goTo(next, true);
};

const INTERRUPTIONS = ['wheel', 'touchstart', 'mousedown'] as const;

onMounted(() => {
  if (scrollTriggerDisabled) ScrollTrigger.enable();
  // gsap's viewport reads the <body> it first saw, and the client router swaps <body> on every navigation.
  const scroller = document.body;
  context = gsap.context(() => {
    triggers = sections().map((section, index) => {
      const proxy = { progress: 0 };
      return gsap.to(proxy, {
        progress: 1,
        ease: 'none',
        onUpdate: () => {
          progress.value[index] = proxy.progress;
        },
        scrollTrigger: { trigger: section, scroller, start: 'top top', end: 'bottom bottom', scrub: SCRUB },
      }).scrollTrigger;
    });
    const read = (self: ScrollTrigger) => {
      const starts = triggers.map((trigger) => trigger?.start ?? 0);
      page.value = self.progress;
      current.value = currentFrame(self.scroll(), window.innerHeight, starts);
      follow();
    };
    pageTrigger = ScrollTrigger.create({
      trigger: root.value,
      scroller,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: read,
      onRefresh: read,
    });
    gsap.to(scrubbed, {
      scroll: 1,
      ease: 'none',
      onUpdate: follow,
      scrollTrigger: { trigger: root.value, scroller, start: 'top top', end: 'bottom bottom', scrub: SCRUB },
    });
  }, root.value ?? undefined);
  // The site's layout makes <body> the scroll container, whose scroll events never reach window.
  document.body.addEventListener('scroll', update, { passive: true });
  document.addEventListener('keydown', step);
  for (const type of INTERRUPTIONS) window.addEventListener(type, stopGlide, { passive: true });
  nextTick(() => ScrollTrigger.refresh());
});

onUnmounted(() => {
  stopGlide();
  document.body.removeEventListener('scroll', update);
  document.removeEventListener('keydown', step);
  for (const type of INTERRUPTIONS) window.removeEventListener(type, stopGlide);
  context?.revert();
  // ScrollTrigger keeps its window listeners after its last trigger, and the client router keeps the window.
  ScrollTrigger.disable();
  scrollTriggerDisabled = true;
});
</script>

<template>
  <div ref="root" class="scroll-story gl-relative gl-bg-application-chrome gl-text-default" :style="STORY_INKS">
    <nav aria-label="Story parts" class="gl-fixed gl-bottom-4 gl-left-4 gl-z-3 md:gl-bottom-5 md:gl-left-7">
      <p aria-hidden="true" class="gl-mb-1 gl-ml-2 gl-text-sm gl-text-subtle">{{ frames[current]?.label }}</p>
      <div role="toolbar" aria-label="Parts" class="gl-flex gl-items-end">
        <RebasedButton
          v-for="(frame, index) in frames"
          :key="frame.id"
          ref="ticks"
          category="tertiary"
          size="small"
          class="group"
          :aria-label="announcement(index, frames.length, frame.label, '')"
          :aria-current="index === current ? 'step' : undefined"
          :tabindex="index === current ? 0 : -1"
          @click="goTo(index, $event.detail === 0)"
          @keydown="moveTick($event, index)"
        >
          <span
            class="gl-mb-1 gl-block gl-w-1 gl-self-end bg-current gl-transition-all gl-duration-slow motion-reduce:gl-transition-none"
            :class="index === current ? 'gl-h-5 opacity-[.95]' : 'gl-h-3 opacity-[.35] group-hover:opacity-[.7]'"
          />
        </RebasedButton>
      </div>
    </nav>

    <p
      aria-hidden="true"
      class="gl-fixed gl-bottom-5 gl-right-4 gl-z-3 gl-hidden gl-text-sm gl-text-subtle pointer-fine:gl-block md:gl-right-7"
    >
      ← → to step
    </p>

    <p role="status" aria-live="polite" class="gl-sr-only">{{ said }}</p>

    <div class="gl-pointer-events-none gl-absolute gl-inset-0 gl-z-1 mix-blend-screen">
      <div class="gl-sticky gl-top-0 gl-h-svh">
        <StoryGround :stages="stages" :frame="stage.frame" :progress="stage.progress" />
      </div>
    </div>

    <div class="gl-pointer-events-none gl-absolute gl-inset-0 gl-z-1">
      <div class="gl-sticky gl-top-0 gl-h-svh">
        <StoryStage :stages="stages" :frame="stage.frame" :progress="stage.progress" />
      </div>
    </div>

    <div
      v-for="(frame, index) in frames"
      :key="frame.id"
      data-frame
      class="gl-relative"
      :style="frame.flows ? { minHeight: '100svh' } : { height: frameSection(index, frame.length).height }"
    >
      <span
        data-landing
        aria-hidden="true"
        class="gl-absolute gl-left-0"
        :style="{ top: frame.flows ? 0 : frameSection(index, frame.length).landing }"
      />
      <div :class="frame.flows ? 'gl-grid gl-min-h-svh' : 'gl-sticky gl-top-0 gl-h-svh gl-overflow-hidden'">
        <component
          :is="COMPONENTS[frame.component]"
          v-bind="bindings(frame, index)"
          @begin="(keyboard: boolean) => goTo(1, keyboard)"
        />
      </div>
    </div>

    <div aria-hidden="true" class="gl-fixed gl-inset-x-0 gl-bottom-0 gl-z-3 gl-h-px gl-bg-strong">
      <div class="gl-h-full gl-origin-left gl-bg-brand-orange-02p" :style="{ transform: `scaleX(${page})` }" />
    </div>
  </div>
</template>

<style scoped>
/* Stepping focuses a frame's heading for a screen reader, not the eye, so it draws no ring, as the prototype. */
.scroll-story :deep(:is(h1, h2, h3)[tabindex='-1']:focus) {
  outline: none;
  box-shadow: none;
}
</style>
