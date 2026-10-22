<script lang="ts">
let disabled = false;
</script>

<script setup lang="ts">
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  type Component,
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import BlockLayer from '../BlockLayer/BlockLayer.vue';
import {
  type Block,
  type BlockScene,
  litBlocks,
  NO_BLOCKS,
  type Square,
  sceneIn,
  squareIn,
} from '../BlockLayer/blockLayer';
import ActiveDaysFrame from '../frames/ActiveDaysFrame/ActiveDaysFrame.vue';
import BusiestMonthFrame from '../frames/BusiestMonthFrame/BusiestMonthFrame.vue';
import ClosingFrame from '../frames/ClosingFrame/ClosingFrame.vue';
import CodeReviewsFrame from '../frames/CodeReviewsFrame/CodeReviewsFrame.vue';
import CollaboratorsFrame from '../frames/CollaboratorsFrame/CollaboratorsFrame.vue';
import CoverFrame from '../frames/CoverFrame/CoverFrame.vue';
import CycleTimeFrame from '../frames/CycleTimeFrame/CycleTimeFrame.vue';
import { shownProgress } from '../frames/frameProgress';
import IssuesEpicsFrame from '../frames/IssuesEpicsFrame/IssuesEpicsFrame.vue';
import LanguagesFrame from '../frames/LanguagesFrame/LanguagesFrame.vue';
import LinesOfCodeFrame from '../frames/LinesOfCodeFrame/LinesOfCodeFrame.vue';
import PersonalityFrame from '../frames/PersonalityFrame/PersonalityFrame.vue';
import TopProjectFrame from '../frames/TopProjectFrame/TopProjectFrame.vue';
import TotalMergeRequestsFrame from '../frames/TotalMergeRequestsFrame/TotalMergeRequestsFrame.vue';
import type { FrameComponent, StoryFrame } from '../storyFrames';
import { passageAt, tweenBlocks } from './blockTween';
import { currentFrame, frameSection, SCRUB } from './scrollStory';

const { frames } = defineProps<{ frames: readonly StoryFrame[] }>();

gsap.registerPlugin(ScrollTrigger);

const COMPONENTS: Record<FrameComponent, Component> = {
  CoverFrame,
  TotalMergeRequestsFrame,
  LinesOfCodeFrame,
  ActiveDaysFrame,
  BusiestMonthFrame,
  CollaboratorsFrame,
  TopProjectFrame,
  LanguagesFrame,
  CodeReviewsFrame,
  IssuesEpicsFrame,
  CycleTimeFrame,
  PersonalityFrame,
  ClosingFrame,
};

const reduced = useReducedMotion();
const progress = ref<number[]>([]);
const page = ref(0);
const current = ref(0);
// The current frame, when it is one with blocks (the cover and the closing frame have none).
const shown = computed(() => (frames[current.value]?.blocks ? current.value : undefined));
const scene = shallowRef<BlockScene>(NO_BLOCKS);
const root = useTemplateRef<HTMLElement>('root');
const layer = useTemplateRef<HTMLElement>('layer');
const blockLayer = useTemplateRef<InstanceType<typeof BlockLayer>>('blockLayer');
let context: gsap.Context | undefined;
let triggers: (ScrollTrigger | undefined)[] = [];
let pageTrigger: ScrollTrigger | undefined;
let squares: (Square | undefined)[] | undefined;
let composing = 0;
const outgoing: Block[] = [];
const incoming: Block[] = [];
const between: Block[] = [];

const bindings = (frame: StoryFrame, index: number) => ({
  ...frame.props,
  progress: shownProgress(progress.value[index] ?? 0, reduced.value),
});

const update = () => ScrollTrigger.update();

const sections = () => gsap.utils.toArray<HTMLElement>('[data-frame]', root.value);

const stageOf = (section: HTMLElement | undefined) => section?.querySelector<HTMLElement>(':scope > .gl-sticky');

// Where each frame's grid sits while its stage is stuck, which is where the sticky layer is.
const stuckSquares = () =>
  sections().map((section) => {
    const cell = section.querySelector('[data-blocks]');
    const stage = stageOf(section);
    return cell && stage ? squareIn(cell.getBoundingClientRect(), stage.getBoundingClientRect()) : undefined;
  });

const shapeOf = (index: number, square: Square | undefined, out: Block[]) => {
  const blocks = frames[index]?.blocks;
  if (!blocks || !square) return undefined;
  return sceneIn({ blocks, index, progress: progress.value[index] ?? 0, reduced: reduced.value, square }, out).blocks;
};

const liveSquare = (index: number): Square | undefined => {
  const square = squares?.[index];
  const stage = stageOf(sections()[index])?.getBoundingClientRect();
  const origin = layer.value?.getBoundingClientRect();
  if (!square || !stage || !origin) return undefined;
  return { ...square, x: square.x + stage.left - origin.left, y: square.y + stage.top - origin.top };
};

const tweened = () => {
  const passage = passageAt(
    pageTrigger?.scroll() ?? 0,
    triggers.map((trigger) => ({ start: trigger?.start ?? 0, end: trigger?.end ?? 0 })),
  );
  const from = shapeOf(passage.from, squares?.[passage.from], outgoing);
  if (passage.from === passage.to) return from;
  const to = shapeOf(passage.to, squares?.[passage.to], incoming);
  const coming = frames[passage.to]?.blocks;
  const arriving = coming ? litBlocks(coming.value, 1) : 0;
  return from || to ? tweenBlocks({ from, to, arriving }, passage.progress, between) : undefined;
};

const cut = (index: number | undefined) =>
  index === undefined ? undefined : shapeOf(index, liveSquare(index), between);

const compose = () => {
  composing = 0;
  squares ??= stuckSquares();
  const index = shown.value;
  const label = (index === undefined ? undefined : frames[index]?.blocks?.label) ?? '';
  const blocks = reduced.value ? cut(index) : tweened();
  if (scene.value.label !== label || scene.value.blocks !== (blocks ?? NO_BLOCKS.blocks)) {
    scene.value = blocks ? { label, blocks } : NO_BLOCKS;
  }
  blockLayer.value?.draw();
};

const redraw = () => {
  if (!composing) composing = requestAnimationFrame(compose);
};

watch([reduced, () => frames], () => {
  squares = undefined;
  redraw();
});

const goTo = (index: number) =>
  root.value
    ?.querySelectorAll<HTMLElement>('[data-landing]')
    [index]?.scrollIntoView({ behavior: reduced.value ? 'auto' : 'smooth', block: 'start' });

onMounted(() => {
  if (disabled) ScrollTrigger.enable();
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
          redraw();
        },
        scrollTrigger: { trigger: section, scroller, start: 'top top', end: 'bottom bottom', scrub: SCRUB },
      }).scrollTrigger;
    });
    const follow = (self: ScrollTrigger) => {
      const starts = triggers.map((trigger) => trigger?.start ?? 0);
      page.value = self.progress;
      current.value = currentFrame(self.scroll(), window.innerHeight, starts);
      redraw();
    };
    pageTrigger = ScrollTrigger.create({
      trigger: root.value,
      scroller,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: follow,
      onRefresh: (self) => {
        squares = undefined;
        follow(self);
      },
    });
  }, root.value ?? undefined);
  // The site's layout makes <body> the scroll container, whose scroll events never reach window.
  document.body.addEventListener('scroll', update, { passive: true });
  nextTick(() => ScrollTrigger.refresh());
});

onUnmounted(() => {
  cancelAnimationFrame(composing);
  document.body.removeEventListener('scroll', update);
  context?.revert();
  // ScrollTrigger keeps its window listeners after its last trigger, and the client router keeps the window.
  ScrollTrigger.disable();
  disabled = true;
});
</script>

<template>
  <div ref="root" class="gl-relative gl-bg-application-chrome gl-text-default">
    <nav
      aria-label="Frames"
      class="gl-fixed gl-right-2 gl-top-1/2 -gl-translate-y-1/2 gl-z-3 gl-flex gl-flex-col gl-gap-3 md:gl-right-5"
    >
      <button
        v-for="(frame, index) in frames"
        :key="frame.id"
        type="button"
        class="group gl-flex gl-h-3 gl-w-3 gl-cursor-pointer gl-items-center gl-justify-center focus-visible:gl-focus"
        :aria-label="frame.label"
        :aria-current="index === current ? 'step' : undefined"
        @click="goTo(index)"
      >
        <span
          class="gl-size-full bg-current gl-transition-opacity gl-duration-slow motion-reduce:gl-transition-none"
          :class="index === current ? 'opacity-[.95]' : 'opacity-[.22] group-hover:opacity-[.6]'"
        />
      </button>
    </nav>

    <div class="gl-pointer-events-none gl-absolute gl-inset-0 gl-z-1">
      <div ref="layer" class="gl-sticky gl-top-0 gl-h-svh">
        <BlockLayer ref="blockLayer" v-bind="scene" />
      </div>
    </div>

    <div
      v-for="(frame, index) in frames"
      :key="frame.id"
      data-frame
      class="gl-relative"
      :style="{ height: frameSection(index, frame.length).height }"
    >
      <span
        data-landing
        aria-hidden="true"
        class="gl-absolute gl-left-0"
        :style="{ top: frameSection(index, frame.length).landing }"
      />
      <div class="gl-sticky gl-top-0 gl-h-svh gl-overflow-hidden">
        <component :is="COMPONENTS[frame.component]" v-bind="bindings(frame, index)" />
      </div>
    </div>

    <div aria-hidden="true" class="gl-fixed gl-inset-x-0 gl-bottom-0 gl-z-3 gl-h-px gl-bg-strong">
      <div class="gl-h-full gl-origin-left gl-bg-brand-orange-02p" :style="{ transform: `scaleX(${page})` }" />
    </div>
  </div>
</template>
