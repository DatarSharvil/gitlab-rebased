<script setup lang="ts">
import { computed } from 'vue';
import RebasedIcon from '~/web/components/rebased/RebasedIcon.vue';
import FrameShell from '~/web/index/frames/FrameShell.vue';
import StoryEyebrow from '~/web/index/frames/StoryEyebrow.vue';
import StoryGround from './StoryGround.vue';
import { dims, type Gathering, REST } from './storyLights';
import { hudOf, type Treatment } from './treatment';

const {
  gathering = REST,
  year = new Date().getUTCFullYear(),
  treatment = 'today',
} = defineProps<{
  gathering?: Gathering;
  year?: number;
  treatment?: Treatment;
}>();

const thisYear = new Date().getUTCFullYear();

const headline = computed(() => {
  if (gathering.kind === 'queued') return `Your ${year} is in the queue.`;
  if (gathering.kind === 'sets') return `Gathering your ${year}.`;
  if (gathering.kind === 'whole') return `Your ${year} is gathered.`;
  return undefined;
});

const hud = computed(() => hudOf(gathering));

const lines = computed(() => {
  if (gathering.kind === 'queued') return ['Your ', ' is in the queue.'];
  if (gathering.kind === 'sets') return ['Gathering your ', '.'];
  if (gathering.kind === 'whole') return ['Your ', ' is gathered.'];
  return undefined;
});
</script>

<template>
  <div v-if="treatment === 'new'" class="gl-dark-scope rb-surface scheme-dark">
    <StoryGround treatment="new" :gathering="gathering" />
    <div class="rb-hud">
      <p class="tl"><RebasedIcon name="tanuki" :size="24" />GitLab</p>
      <p v-if="hud" class="tr">
        {{ hud.label }}<b v-if="hud.figures">{{ hud.figures }}</b>
      </p>
    </div>
    <section :class="['rb-content', dims(gathering) ? 'gather' : 'signin']">
      <div class="copy">
        <div aria-live="polite">
          <h1 v-if="lines" class="rb-hl">
            {{ lines[0] }}<b>{{ year }}</b>{{ lines[1] }}
          </h1>
          <h1 v-else class="rb-cover">
            Rebased{{ ' ' }}<span>{{ thisYear }}</span>
          </h1>
        </div>
        <slot />
      </div>
    </section>
  </div>
  <FrameShell
    v-else
    :class="[
      'gl-flex gl-min-h-svh gl-items-start overflow-x-clip gl-pb-12 md:gl-items-end md:pt-[112px] md:gl-pb-13',
      dims(gathering) ? 'pt-[330px]' : 'gl-pt-18',
    ]"
  >
    <StoryGround :gathering="gathering" />
    <div
      class="gl-pointer-events-none gl-absolute gl-inset-0 gl-transition-opacity gl-duration-slow motion-reduce:gl-transition-none"
      :class="dims(gathering) && 'gl-opacity-2'"
    >
      <StoryEyebrow />
    </div>
    <p
      class="gl-absolute top-[72px] left-[24px] gl-z-1 gl-flex gl-items-center gap-[6px] text-[22px] gl-font-semibold tracking-[-.02em] md:top-[28px] md:left-[80px] md:text-[26px]"
    >
      <RebasedIcon name="tanuki" :size="24" />
      GitLab
    </p>

    <div class="gl-relative gl-z-1 gl-w-full gl-min-w-0 md:max-w-[min(72vw,900px)]">
      <div aria-live="polite">
        <h1
          v-if="headline"
          class="gl-font-semibold leading-[1.02] tracking-[-.045em] text-[clamp(40px,min(11vw,9svh),64px)] md:text-[clamp(48px,min(5.6vw,11svh),88px)]"
        >
          {{ headline }}
        </h1>
        <h1
          v-else
          class="ml-[-.07em] gl-font-semibold leading-[.84] tracking-[-.06em] text-[clamp(68px,min(22vw,27svh),150px)] md:text-[clamp(64px,min(17vw,27svh),280px)]"
        >
          <span class="gl-block">Rebased</span>{{ ' ' }}<span class="gl-block">{{ thisYear }}</span>
        </h1>
      </div>
      <div class="[&_p]:[text-shadow:0_0_16px_rgba(19,18,25,.85),0_2px_28px_rgba(19,18,25,.7)]">
        <slot />
      </div>
    </div>
  </FrameShell>
</template>
