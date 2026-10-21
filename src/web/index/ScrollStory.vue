<script lang="ts">
let disabled = false;
</script>

<script setup lang="ts">
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { nextTick, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import BlockLayer from './BlockLayer.vue';
import { type BlockScene, blockShape, NO_BLOCKS, shownBlocks, squareIn } from './blockLayer';
import { shownProgress } from './frames/frameProgress';
import { currentFrame, frameFlip, frameSection, railBehavior, SCRUB, type StoryFrame, takesFlip } from './scrollStory';

const { frames } = defineProps<{ frames: readonly StoryFrame[] }>();

gsap.registerPlugin(ScrollTrigger);

const reduced = useReducedMotion();
const progress = ref<number[]>([]);
const page = ref(0);
const current = ref(0);
const shown = ref<number>();
const scene = shallowRef<BlockScene>(NO_BLOCKS);
const root = useTemplateRef<HTMLElement>('root');
const layer = useTemplateRef<HTMLElement>('layer');
let context: gsap.Context | undefined;

const bindings = (frame: StoryFrame, index: number) => ({
  ...frame.props,
  progress: shownProgress(progress.value[index] ?? 0, reduced.value),
  ...(takesFlip(frame.component) ? { flip: frameFlip(index) } : {}),
});

const update = () => ScrollTrigger.update();

const sections = () => gsap.utils.toArray<HTMLElement>('[data-frame]', root.value);

const redraw = () => {
  const index = shown.value;
  const blocks = index === undefined ? undefined : frames[index]?.blocks;
  const cell = index === undefined ? undefined : sections()[index]?.querySelector('[data-blocks]');
  if (index === undefined || !blocks || !cell || !layer.value) {
    scene.value = NO_BLOCKS;
    return;
  }
  scene.value = {
    label: blocks.label,
    blocks: blockShape({
      value: blocks.value,
      index,
      progress: shownProgress(progress.value[index] ?? 0, reduced.value),
      square: squareIn(cell.getBoundingClientRect(), layer.value.getBoundingClientRect()),
    }),
  };
};

watch([reduced, () => frames], redraw);

const goTo = (index: number) =>
  root.value
    ?.querySelectorAll<HTMLElement>('[data-landing]')
    [index]?.scrollIntoView({ behavior: railBehavior(reduced.value), block: 'start' });

onMounted(() => {
  if (disabled) ScrollTrigger.enable();
  // gsap's viewport reads the <body> it first saw, and the client router swaps <body> on every navigation.
  const scroller = document.body;
  context = gsap.context(() => {
    const triggers = sections().map((section, index) => {
      const proxy = { progress: 0 };
      return gsap.to(proxy, {
        progress: 1,
        ease: 'none',
        onUpdate: () => {
          progress.value[index] = proxy.progress;
          if (index === shown.value) redraw();
        },
        scrollTrigger: { trigger: section, scroller, start: 'top top', end: 'bottom bottom', scrub: SCRUB },
      }).scrollTrigger;
    });
    const follow = (self: ScrollTrigger) => {
      const starts = triggers.map((trigger) => trigger?.start ?? 0);
      page.value = self.progress;
      current.value = currentFrame(self.scroll(), window.innerHeight, starts);
      shown.value = shownBlocks(frames, self.scroll(), window.innerHeight, starts);
      redraw();
    };
    ScrollTrigger.create({
      trigger: root.value,
      scroller,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: follow,
      onRefresh: follow,
    });
  }, root.value ?? undefined);
  // The site's layout makes <body> the scroll container, whose scroll events never reach window.
  document.body.addEventListener('scroll', update, { passive: true });
  nextTick(() => ScrollTrigger.refresh());
});

onUnmounted(() => {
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
      class="gl-fixed gl-right-2 gl-top-1/2 -gl-translate-y-1/2 gl-z-3 gl-flex gl-flex-col gl-gap-2 md:gl-right-5"
    >
      <button
        v-for="(frame, index) in frames"
        :key="frame.id"
        type="button"
        class="group gl-flex gl-h-6 gl-w-6 gl-cursor-pointer gl-items-center gl-justify-center gl-rounded-base focus-visible:gl-focus"
        :aria-label="frame.label"
        :aria-current="index === current ? 'step' : undefined"
        @click="goTo(index)"
      >
        <span
          class="size-[5px] bg-current gl-transition-all gl-duration-slow motion-reduce:gl-transition-none"
          :class="index === current ? 'opacity-[.95] gl-scale-150' : 'opacity-[.22] group-hover:opacity-[.6]'"
        />
      </button>
    </nav>

    <div class="gl-pointer-events-none gl-absolute gl-inset-0 gl-z-1">
      <div ref="layer" class="gl-sticky gl-top-0 gl-h-svh">
        <BlockLayer v-bind="scene" />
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
        <component :is="frame.component" v-bind="bindings(frame, index)" />
      </div>
    </div>

    <div aria-hidden="true" class="gl-fixed gl-inset-x-0 gl-bottom-0 gl-z-3 gl-h-px gl-bg-strong">
      <div class="gl-h-full gl-origin-left gl-bg-brand-orange-02p" :style="{ transform: `scaleX(${page})` }" />
    </div>
  </div>
</template>
