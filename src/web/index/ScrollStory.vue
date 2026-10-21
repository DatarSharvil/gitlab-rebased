<script lang="ts">
let disabled = false;
</script>

<script setup lang="ts">
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { nextTick, onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import { shownProgress } from './frames/frameProgress';
import {
  currentFrame,
  frameFlip,
  frameSection,
  railBehavior,
  SCRUB,
  type StoryFrame,
  takesFlip,
} from './scrollStory';

const { frames } = defineProps<{ frames: readonly StoryFrame[] }>();

gsap.registerPlugin(ScrollTrigger);

const reduced = useReducedMotion();
const progress = ref<number[]>([]);
const page = ref(0);
const current = ref(0);
const root = useTemplateRef<HTMLElement>('root');
let context: gsap.Context | undefined;

const bindings = (frame: StoryFrame, index: number) => ({
  ...frame.props,
  progress: shownProgress(progress.value[index] ?? 0, reduced.value),
  ...(takesFlip(frame.component) ? { flip: frameFlip(index) } : {}),
});

const update = () => ScrollTrigger.update();

const sections = () => gsap.utils.toArray<HTMLElement>('[data-frame]', root.value);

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
        },
        scrollTrigger: { trigger: section, scroller, start: 'top top', end: 'bottom bottom', scrub: SCRUB },
      }).scrollTrigger;
    });
    const follow = (self: ScrollTrigger) => {
      page.value = self.progress;
      current.value = currentFrame(
        self.scroll(),
        window.innerHeight,
        triggers.map((trigger) => trigger?.start ?? 0),
      );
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
  <div ref="root" class="gl-relative gl-bg-brand-charcoal gl-text-neutral-0">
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
          class="size-[5px] gl-bg-neutral-0 gl-transition-all gl-duration-slow motion-reduce:gl-transition-none"
          :class="index === current ? 'opacity-[.95] gl-scale-150' : 'opacity-[.22] group-hover:opacity-[.6]'"
        />
      </button>
    </nav>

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

    <div aria-hidden="true" class="gl-fixed gl-inset-x-0 gl-bottom-0 gl-z-3 gl-h-px gl-bg-alpha-light-16">
      <div class="gl-h-full gl-origin-left gl-bg-brand-orange-02p" :style="{ transform: `scaleX(${page})` }" />
    </div>
  </div>
</template>
