<script setup lang="ts">
import { gsap } from 'gsap';
import type { Swiper as SwiperType } from 'swiper';
import { EffectCreative, Keyboard, Pagination } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/vue';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import 'swiper/css';
import 'swiper/css/effect-creative';
import 'swiper/css/pagination';

import type { z } from 'zod';
import type { userInfoSchema } from '~/cli/user_info/user_etl';
import type { RunCapabilities } from '~/shared/capabilities';
import { audioManager } from '../components/audioManager';
import CapabilityNotice from '../components/CapabilityNotice.vue';
import { pageUrl } from '../components/sitePages';
import UserAvatar from '../components/UserAvatar.vue';
import { languageName } from '../figures/languages';
import { codePersonality } from './codePersonality';
import { type StorySources, storyFigures } from './storyFigures';
import { storySlides } from './storySlides';

type UserInfo = z.infer<typeof userInfoSchema>;

const props = defineProps<{
  authoredMergeRequests: StorySources['authoredMergeRequests'];
  reviewedMergeRequests: StorySources['reviewedMergeRequests'];
  issues: StorySources['issues'];
  epics: StorySources['epics'];
  userInfo: UserInfo;
  gitlabYear: string;
  capabilities: RunCapabilities;
  base: string;
}>();

const swiperRef = ref<SwiperType | null>(null);
const activeIndex = ref(0);
const isPlaying = ref(false);
const showMusicPrompt = ref(true);
const progress = ref(0);
const autoAdvanceInterval = ref<ReturnType<typeof setInterval> | null>(null);

const syncInterval = ref<ReturnType<typeof setInterval> | null>(null);

const toggleMusic = async () => {
  isPlaying.value = await audioManager.toggle();
  showMusicPrompt.value = false;
};

const figures = computed(() =>
  storyFigures(
    {
      authoredMergeRequests: props.authoredMergeRequests,
      reviewedMergeRequests: props.reviewedMergeRequests,
      issues: props.issues,
      epics: props.epics,
      username: props.userInfo.username,
    },
    props.gitlabYear,
  ),
);

const personality = computed(() => codePersonality(figures.value));

const dashboard = computed(() => pageUrl(props.base, 'overview', window.location.href));

const linkedInShareUrl = computed(() => {
  const currentUrl = encodeURIComponent(window.location.href);
  const title = encodeURIComponent(`My GitLab Rebased ${props.gitlabYear}`);
  return `https://www.linkedin.com/sharing/share-offsite/?url=${currentUrl}&title=${title}`;
});

const onSwiper = (swiper: SwiperType) => {
  swiperRef.value = swiper;
};

const onSlideChange = (swiper: SwiperType) => {
  activeIndex.value = swiper.activeIndex;
  progress.value = 0;
  animateSlide(swiper.activeIndex);
};

const animateSlide = (index: number) => {
  const slideEl = document.querySelector(`[data-slide-index="${index}"]`);
  if (!slideEl) return;

  const animatedEls = slideEl.querySelectorAll('.animate-in');
  gsap.set(animatedEls, { opacity: 0, y: 30 });
  gsap.to(animatedEls, {
    opacity: 1,
    y: 0,
    duration: 0.6,
    stagger: 0.15,
    ease: 'power2.out',
  });

  const numberEls = slideEl.querySelectorAll('.count-up');
  numberEls.forEach((el) => {
    const target = parseInt(el.getAttribute('data-target') || '0', 10);
    gsap.fromTo(
      el,
      { textContent: 0 },
      {
        textContent: target,
        duration: 1.5,
        ease: 'power2.out',
        snap: { textContent: 1 },
        onUpdate: () => {
          el.textContent = Math.round(Number(el.textContent)).toLocaleString();
        },
      },
    );
  });
};

const startExperience = async () => {
  showMusicPrompt.value = false;
  await audioManager.start();
  isPlaying.value = audioManager.isPlaying;
  animateSlide(0);
};

const skipMusic = () => {
  showMusicPrompt.value = false;
  audioManager.savePreference(false);
  animateSlide(0);
};

const goToSlide = (index: number) => {
  swiperRef.value?.slideTo(index);
};

const nextSlide = () => {
  swiperRef.value?.slideNext();
};

const prevSlide = () => {
  swiperRef.value?.slidePrev();
};

watch(activeIndex, () => {
  if (autoAdvanceInterval.value) {
    clearInterval(autoAdvanceInterval.value);
  }
  progress.value = 0;
});

onMounted(async () => {
  syncInterval.value = setInterval(() => {
    isPlaying.value = audioManager.isPlaying;
  }, 500);

  const savedPref = audioManager.loadPreference();

  if (savedPref !== null) {
    showMusicPrompt.value = false;
    animateSlide(0);
  }
  if (savedPref === true && !audioManager.isPlaying) {
    await audioManager.start();
    isPlaying.value = audioManager.isPlaying;
  }
});

onUnmounted(() => {
  if (syncInterval.value) {
    clearInterval(syncInterval.value);
  }
  if (autoAdvanceInterval.value) {
    clearInterval(autoAdvanceInterval.value);
  }
});

const formatNumber = (n: number) => n.toLocaleString();
</script>

<template>
  <Transition name="fade">
    <div
      v-if="showMusicPrompt"
      class="gl-fixed gl-inset-0 gl-z-4 gl-flex gl-items-center gl-justify-center gl-bg-overlay gl-backdrop-blur"
    >
      <div class="gl-bg-default gl-rounded-2xl gl-p-7 gl-max-w-62 gl-mx-5 gl-text-center gl-border-1 gl-border-default">
        <div class="gl-text-[3.75rem] gl-leading-1 gl-mb-5">🎵</div>
        <h2 class="gl-heading-2 gl-mb-3">Ready for your GitLab Rebased?</h2>
        <p class="gl-text-subtle gl-mb-6">This experience is best with sound. Enable 8-bit music?</p>
        <div class="gl-flex gl-gap-4 gl-justify-center">
          <button
            type="button"
            class="gl-px-6 gl-py-4 gl-bg-linear-to-r from-(--gl-color-brand-purple-02p) to-(--gl-color-red-500) gl-text-neutral-0 gl-rounded-full gl-font-bold hover:gl-scale-105 focus-visible:gl-focus gl-transition-all gl-duration-medium"
            @click="startExperience"
          >
            🔊 Yes, let's go!
          </button>
          <button
            type="button"
            class="gl-px-6 gl-py-4 bg-(--gl-button-default-primary-background-color-default) text-(--gl-button-default-primary-foreground-color-default) inset-ring inset-ring-(--gl-button-default-primary-border-color-default) hover:inset-ring-(--gl-button-default-primary-border-color-hover) gl-rounded-full gl-font-bold hover:bg-(--gl-button-default-primary-background-color-hover) focus-visible:gl-focus gl-transition-all gl-duration-medium"
            @click="skipMusic"
          >
            🔇 No thanks
          </button>
        </div>
      </div>
    </div>
  </Transition>

  <div class="rebased-container gl-h-screen gl-w-full gl-overflow-hidden gl-bg-brand-charcoal gl-relative">
    <div class="gl-absolute gl-top-5 gl-left-5 gl-right-5 gl-z-3 gl-flex gl-gap-2">
      <button
        v-for="(slide, index) in storySlides"
        :key="slide.id"
        type="button"
        class="gl-h-2 gl-flex-1 gl-rounded-full gl-bg-alpha-light-36 gl-overflow-hidden gl-cursor-pointer"
        :aria-label="`Go to slide ${index + 1}`"
        @click="goToSlide(index)"
      >
        <div
          class="gl-h-full gl-bg-brand-white gl-transition-all gl-duration-[300ms]"
          :style="{
            width: index < activeIndex ? '100%' : index === activeIndex ? `${progress}%` : '0%',
          }"
        />
      </button>
    </div>

    <button
      type="button"
      class="gl-absolute gl-top-9 gl-right-5 gl-z-3 gl-p-4 gl-rounded-full gl-bg-alpha-light-8 gl-backdrop-blur hover:gl-bg-alpha-light-24 focus-visible:gl-focus gl-transition-all gl-duration-medium"
      @click="toggleMusic"
    >
      <span v-if="isPlaying" class="gl-text-size-h2 gl-leading-28">🔊</span>
      <span v-else class="gl-text-size-h2 gl-leading-28">🔇</span>
    </button>

    <button
      v-if="activeIndex > 0"
      type="button"
      class="gl-absolute gl-left-5 gl-top-1/2 -gl-translate-y-1/2 gl-z-3 gl-p-4 gl-rounded-full gl-bg-alpha-light-8 gl-backdrop-blur hover:gl-bg-alpha-light-24 focus-visible:gl-focus gl-transition-all gl-duration-medium"
      @click="prevSlide"
    >
      <svg class="gl-w-6 gl-h-6 gl-text-neutral-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <title>Previous slide</title>
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
      </svg>
    </button>
    <button
      v-if="activeIndex < storySlides.length - 1"
      type="button"
      class="gl-absolute gl-right-5 gl-top-1/2 -gl-translate-y-1/2 gl-z-3 gl-p-4 gl-rounded-full gl-bg-alpha-light-8 gl-backdrop-blur hover:gl-bg-alpha-light-24 focus-visible:gl-focus gl-transition-all gl-duration-medium"
      @click="nextSlide"
    >
      <svg class="gl-w-6 gl-h-6 gl-text-neutral-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <title>Next slide</title>
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
      </svg>
    </button>

    <Swiper
      :modules="[EffectCreative, Pagination, Keyboard]"
      :effect="'creative'"
      :creative-effect="{
        prev: { shadow: true, translate: ['-20%', 0, -1] },
        next: { translate: ['100%', 0, 0] },
      }"
      :keyboard="{ enabled: true }"
      :grab-cursor="true"
      class="gl-h-full gl-w-full"
      @swiper="onSwiper"
      @slide-change="onSlideChange"
    >
      <SwiperSlide v-for="(slide, index) in storySlides" :key="slide.id">
        <div
          :data-slide-index="index"
          :class="[
            'gl-h-full gl-w-full gl-flex gl-flex-col gl-items-center gl-justify-center gl-p-7 gl-bg-linear-to-br',
            slide.gradient,
          ]"
        >
          <div v-if="slide.id === 'intro'" class="gl-text-center">
            <h1
              class="animate-in gl-flex gl-flex-col gl-items-center gl-gap-2 gl-text-[3rem] gl-leading-1 md:gl-text-[4.5rem] md:gl-leading-1 gl-font-[900] gl-tracking-tight gl-text-neutral-0"
            >
              <span>GitLab</span>

              <div class="gl-flex gl-items-center gl-gap-3 md:gl-gap-5">
                <span>Rebased</span>

                <svg
                  aria-hidden="true"
                  class="tanuki-icon gl-w-11 gl-h-11 md:gl-w-12 md:gl-h-12"
                  viewBox="95 95 190 180"
                  fill="none"
                >
                  <path
                    d="M265.26416,174.37243l-.2134-.55822-21.19899-55.30908c-.4236-1.08359-1.18542-1.99642-2.17699-2.62689-.98837-.63373-2.14749-.93253-3.32305-.87014-1.1689.06239-2.29195.48925-3.20809,1.21821-.90957.73554-1.56629,1.73047-1.87493,2.85346l-14.31327,43.80662h-57.90965l-14.31327-43.80662c-.30864-1.12299-.96536-2.11791-1.87493-2.85346-.91614-.72895-2.03911-1.15582-3.20809-1.21821-1.17548-.06239-2.33468.23641-3.32297.87014-.99166.63047-1.75348,1.5433-2.17707,2.62689l-21.19891,55.31237-.21348.55493c-6.28158,16.38521-.92929,34.90803,13.05891,45.48782.02621.01641.04922.03611.07552.05582l.18719.14119,32.29094,24.17392,15.97151,12.09024,9.71951,7.34871c2.34117,1.77316,5.57877,1.77316,7.92002,0l9.71943-7.34871,15.96822-12.09024,32.48142-24.31511c.02958-.02299.05588-.04269.08538-.06568,13.97834-10.57977,19.32735-29.09604,13.04905-45.47796Z"
                    fill="white"
                  />
                  <path
                    d="M265.26416,174.37243l-.2134-.55822c-10.5174,2.16062-20.20405,6.6099-28.49844,12.81593-.1346.0985-25.20497,19.05805-46.55171,35.19699,15.84998,11.98517,29.6477,22.40405,29.6477,22.40405l32.48142-24.31511c.02958-.02299.05588-.04269.08538-.06568,13.97834-10.57977,19.32735-29.09604,13.04905-45.47796Z"
                    fill="rgba(255,255,255,0.85)"
                  />
                  <path
                    d="M160.34962,244.23117l15.97151,12.09024,9.71951,7.34871c2.34117,1.77316,5.57877,1.77316,7.92002,0l9.71943-7.34871,15.96822-12.09024s-13.79772-10.41888-29.6477-22.40405c-15.85327,11.98517-29.65099,22.40405-29.65099,22.40405Z"
                    fill="rgba(255,255,255,0.7)"
                  />
                  <path
                    d="M143.44561,186.63014c-8.29111-6.20274-17.97446-10.65531-28.49507-12.81264l-.21348.55493c-6.28158,16.38521-.92929,34.90803,13.05891,45.48782.02621.01641.04922.03611.07552.05582l.18719.14119,32.29094,24.17392s13.79772-10.41888,29.65099-22.40405c-21.34673-16.13894-46.42031-35.09848-46.55499-35.19699Z"
                    fill="rgba(255,255,255,0.85)"
                  />
                  <g class="sparkles">
                    <path
                      d="M270,130 L273,140 L283,143 L273,146 L270,156 L267,146 L257,143 L267,140 Z"
                      fill="#FCA326"
                    />
                    <path
                      d="M120,145 L122,150 L127,152 L122,154 L120,159 L118,154 L113,152 L118,150 Z"
                      fill="#FFB84D"
                      opacity="0.8"
                    />
                    <path
                      d="M255,235 L257,242 L264,244 L257,246 L255,253 L253,246 L246,244 L253,242 Z"
                      fill="#FCA326"
                      opacity="0.9"
                    />
                  </g>
                </svg>

                <span class="gl-tabular-nums">{{ gitlabYear }}</span>
              </div>
            </h1>

            <div class="animate-in gl-mt-6 gl-w-15 gl-h-2 gl-rounded-full gl-bg-alpha-light-40 gl-mx-auto"></div>

            <div class="animate-in gl-mt-7 gl-flex gl-items-center gl-gap-4 gl-justify-center">
              <img
                v-if="userInfo.avatarUrl"
                :src="userInfo.avatarUrl"
                :alt="userInfo.name"
                width="64"
                height="64"
                fetchpriority="high"
                decoding="async"
                class="gl-w-11 gl-h-11 gl-rounded-full gl-border-4 gl-border-alpha-light-40"
              />
              <UserAvatar v-else :username="userInfo.username" :size="64" />
              <div class="gl-text-left">
                <p class="gl-text-neutral-0 gl-font-bold gl-text-size-h2 gl-leading-28">{{ userInfo.name }}</p>
                <p class="gl-text-neutral-0">@{{ userInfo.username }}</p>
              </div>
            </div>
            <p class="animate-in gl-mt-7 gl-text-neutral-0 gl-text-base gl-leading-20">Tap or swipe to continue →</p>
          </div>
          <div v-else-if="slide.id === 'total-mrs'" class="gl-text-center">
            <svg
              aria-hidden="true"
              class="animate-in gl-text-neutral-0 gl-w-11 gl-h-11 md:gl-w-12 md:gl-h-12 gl-mx-auto gl-mb-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <circle cx="18" cy="18" r="3" fill="currentColor" stroke="currentColor" />
              <circle cx="6" cy="6" r="3" fill="currentColor" stroke="currentColor" />
              <path d="M13 6h3a2 2 0 0 1 2 2v7" stroke="currentColor" stroke-linecap="round" />
              <path d="M6 9v6" stroke="currentColor" stroke-linecap="round" />
            </svg>
            <p class="animate-in gl-text-neutral-0 gl-text-size-h2 gl-leading-28 gl-mb-5">This year you shipped</p>
            <div
              class="animate-in gl-text-[6rem] gl-leading-1 md:gl-text-[8rem] md:gl-leading-1 gl-font-[900] gl-text-neutral-0 count-up"
              :data-target="figures.totalAuthoredMRs"
            >
              0
            </div>
            <p class="animate-in gl-text-size-h-display gl-leading-36 gl-text-neutral-0 gl-font-bold gl-mt-3">
              Merge Requests
            </p>
            <div class="animate-in gl-mt-7 gl-grid gl-grid-cols-2 gl-gap-6 gl-max-w-62">
              <div class="gl-bg-alpha-light-8 gl-backdrop-blur gl-rounded-xl gl-p-5">
                <div
                  class="gl-text-size-h1-xl gl-leading-42 gl-font-bold gl-text-neutral-0 count-up"
                  :data-target="figures.totalReviewedMRs"
                >
                  0
                </div>
                <p class="gl-text-neutral-0">Reviews given</p>
              </div>
              <div class="gl-bg-alpha-light-8 gl-backdrop-blur gl-rounded-xl gl-p-5">
                <div
                  class="gl-text-size-h1-xl gl-leading-42 gl-font-bold gl-text-neutral-0 count-up"
                  :data-target="figures.uniqueProjects"
                >
                  0
                </div>
                <p class="gl-text-neutral-0">Projects</p>
              </div>
            </div>
          </div>
          <div v-else-if="slide.id === 'lines-of-code'" class="gl-text-center">
            <svg
              aria-hidden="true"
              class="animate-in gl-text-neutral-0 gl-w-11 gl-h-11 md:gl-w-12 md:gl-h-12 gl-mx-auto gl-mb-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <polyline points="16 18 22 12 16 6" stroke-linecap="round" stroke-linejoin="round" />
              <polyline points="8 6 2 12 8 18" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" tone="inverse" />
            <template v-else>
              <p class="animate-in gl-text-neutral-0 gl-text-size-h2 gl-leading-28 gl-mb-5">Your fingers typed</p>

              <div class="animate-in gl-flex gl-items-center gl-justify-center gl-gap-5 gl-mb-4">
                <div class="gl-flex gl-flex-col gl-gap-2">
                  <div class="gl-h-3 bg-(--gl-color-green-200) gl-rounded-full" style="width: 120px"></div>
                  <div class="gl-h-3 bg-(--gl-color-green-200) gl-rounded-full" style="width: 140px"></div>
                  <div class="gl-h-3 bg-(--gl-color-green-200) gl-rounded-full" style="width: 100px"></div>
                  <div class="gl-h-3 bg-(--gl-color-green-200) gl-rounded-full" style="width: 130px"></div>
                </div>
                <div>
                  <span class="text-(--gl-color-green-100) gl-text-size-h2 gl-leading-28 gl-font-bold">+</span>
                  <span
                    class="gl-text-[3.75rem] gl-leading-1 md:gl-text-[4.5rem] md:gl-leading-1 gl-font-[900] gl-text-neutral-0 count-up"
                    :data-target="figures.totalLinesAdded"
                    >0</span
                  >
                </div>
              </div>
              <p class="animate-in gl-text-700-fixed gl-leading-32 gl-text-neutral-0 gl-mt-3">lines added</p>

              <div class="animate-in gl-mt-6 gl-flex gl-items-center gl-justify-center gl-gap-5 gl-mb-4">
                <div>
                  <span class="gl-text-brand-pink-01g gl-text-size-h2 gl-leading-28 gl-font-bold">-</span>
                  <span
                    class="gl-text-[3rem] gl-leading-1 md:gl-text-[3.75rem] md:gl-leading-1 gl-font-bold gl-text-neutral-0 count-up"
                    :data-target="figures.totalLinesDeleted"
                    >0</span
                  >
                </div>
                <div class="gl-flex gl-flex-col gl-gap-2">
                  <div class="gl-h-3 gl-bg-brand-pink-01g gl-rounded-full" style="width: 90px"></div>
                  <div class="gl-h-3 gl-bg-brand-pink-01g gl-rounded-full" style="width: 110px"></div>
                  <div class="gl-h-3 gl-bg-brand-pink-01g gl-rounded-full" style="width: 80px"></div>
                </div>
              </div>
              <p class="animate-in gl-text-size-h2 gl-leading-28 gl-text-neutral-0 gl-mt-3">lines deleted</p>
              <p class="animate-in gl-mt-7 gl-text-neutral-0 gl-text-500-fixed gl-leading-28">
                Net impact:
                <span class="gl-font-bold gl-text-neutral-0">{{
                  formatNumber(figures.totalLinesAdded - figures.totalLinesDeleted)
                }}</span>
                lines
              </p>
            </template>
          </div>
          <div v-else-if="slide.id === 'active-days'" class="gl-text-center">
            <svg
              aria-hidden="true"
              class="animate-in gl-text-neutral-0 gl-w-11 gl-h-11 md:gl-w-12 md:gl-h-12 gl-mx-auto gl-mb-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
              <rect x="7" y="14" width="2" height="2" fill="currentColor" />
              <rect x="11" y="14" width="2" height="2" fill="currentColor" />
              <rect x="15" y="14" width="2" height="2" fill="currentColor" />
            </svg>
            <p class="animate-in gl-text-neutral-0 gl-text-size-h2 gl-leading-28 gl-mb-5">You were active on</p>
            <div
              class="animate-in gl-text-[6rem] gl-leading-1 md:gl-text-[8rem] md:gl-leading-1 gl-font-[900] gl-text-neutral-0 count-up"
              :data-target="figures.activeDays"
            >
              0
            </div>
            <p class="animate-in gl-text-size-h-display gl-leading-36 gl-text-neutral-0 gl-font-bold gl-mt-3">
              days this year
            </p>
            <p class="animate-in gl-mt-6 gl-text-neutral-0 gl-text-size-h2 gl-leading-28">
              That's {{ figures.activeDaysPercent }}% of the year!
            </p>
            <div
              class="animate-in gl-mt-7 gl-w-full gl-max-w-62 gl-h-5 gl-bg-alpha-light-24 gl-rounded-full gl-overflow-hidden"
            >
              <div
                class="gl-h-full gl-bg-brand-white gl-rounded-full gl-transition-all gl-duration-[1000ms]"
                :style="{ width: `${figures.activeDaysPercent}%` }"
              />
            </div>
          </div>
          <div v-else-if="slide.id === 'busiest-month'" class="gl-text-center">
            <svg
              aria-hidden="true"
              class="animate-in gl-text-neutral-0 gl-w-11 gl-h-11 md:gl-w-12 md:gl-h-12 gl-mx-auto gl-mb-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
              <path
                d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"
              />
              <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
              <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
            </svg>
            <p class="animate-in gl-text-neutral-0 gl-text-size-h2 gl-leading-28 gl-mb-5">Your busiest month was</p>
            <div
              class="animate-in gl-text-[3rem] gl-leading-1 md:gl-text-[3.75rem] md:gl-leading-1 gl-font-[900] gl-text-neutral-0"
            >
              {{ figures.busiestMonth.month }}
            </div>
            <div class="animate-in gl-mt-6 gl-bg-alpha-light-8 gl-backdrop-blur gl-rounded-xl gl-p-6 gl-inline-block">
              <div
                class="gl-text-[3.75rem] gl-leading-1 gl-font-bold gl-text-neutral-0 count-up"
                :data-target="figures.busiestMonth.count"
              >
                0
              </div>
              <p class="gl-text-neutral-0 gl-mt-3">merge requests shipped</p>
            </div>
            <p class="animate-in gl-mt-7 gl-text-neutral-0 gl-text-500-fixed gl-leading-28">🔥 You were on fire!</p>
          </div>
          <div v-else-if="slide.id === 'collaborators'" class="gl-text-center">
            <svg
              aria-hidden="true"
              class="animate-in gl-text-neutral-0 gl-w-11 gl-h-11 md:gl-w-12 md:gl-h-12 gl-mx-auto gl-mb-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <p class="animate-in gl-text-neutral-0 gl-text-size-h2 gl-leading-28 gl-mb-5">You collaborated with</p>
            <div
              class="animate-in gl-text-[6rem] gl-leading-1 md:gl-text-[8rem] md:gl-leading-1 gl-font-[900] gl-text-neutral-0 count-up"
              :data-target="figures.uniqueCollaborators"
            >
              0
            </div>
            <p class="animate-in gl-text-size-h-display gl-leading-36 gl-text-neutral-0 gl-font-bold gl-mt-3">
              amazing developers
            </p>
            <p class="animate-in gl-mt-7 gl-text-neutral-0 gl-text-500-fixed gl-leading-28">
              Through code reviews, commits, and teamwork! 🤝
            </p>
          </div>
          <div v-else-if="slide.id === 'top-project'" class="gl-text-center">
            <svg
              aria-hidden="true"
              class="animate-in gl-text-neutral-0 gl-w-11 gl-h-11 md:gl-w-12 md:gl-h-12 gl-mx-auto gl-mb-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="2" fill="currentColor" />
            </svg>
            <p class="animate-in gl-text-neutral-0 gl-text-size-h2 gl-leading-28 gl-mb-5">Your #1 project was</p>
            <div
              class="animate-in gl-text-size-h1-xl gl-leading-42 md:gl-text-[3rem] md:gl-leading-1 gl-font-[900] gl-text-neutral-0 gl-wrap-break-word gl-max-w-62"
            >
              {{ figures.mostActiveProject[0] }}
            </div>
            <div class="animate-in gl-mt-7 gl-bg-alpha-light-8 gl-backdrop-blur gl-rounded-xl gl-p-6 gl-inline-block">
              <div
                class="gl-text-[3.75rem] gl-leading-1 gl-font-bold gl-text-neutral-0 count-up"
                :data-target="figures.mostActiveProject[1]"
              >
                0
              </div>
              <p class="gl-text-neutral-0 gl-mt-3">merge requests</p>
            </div>
          </div>
          <div v-else-if="slide.id === 'languages'" class="gl-text-center">
            <svg
              aria-hidden="true"
              class="animate-in gl-text-neutral-0 gl-w-11 gl-h-11 md:gl-w-12 md:gl-h-12 gl-mx-auto gl-mb-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <rect x="2" y="3" width="20" height="18" rx="2" />
              <line x1="7" y1="8" x2="7" y2="8" />
              <line x1="7" y1="12" x2="7" y2="12" />
              <polyline points="9 16 13 16" stroke-linecap="round" />
            </svg>
            <p class="animate-in gl-text-neutral-0 gl-text-size-h2 gl-leading-28 gl-mb-6">Your top languages</p>
            <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" tone="inverse" />
            <template v-else>
              <div class="animate-in gl-grid gl-grid-cols-2 md:gl-grid-cols-3 gl-gap-5 gl-max-w-88 gl-w-full gl-px-5">
                <div
                  v-for="(lang, idx) in figures.topLanguages"
                  :key="lang[0]"
                  class="gl-bg-alpha-light-8 gl-backdrop-blur gl-rounded-xl gl-p-5 gl-flex gl-flex-col gl-items-center gl-justify-center gl-text-center"
                >
                  <span class="gl-text-700-fixed gl-leading-32 gl-font-[900] gl-text-neutral-0 gl-mb-2"
                    >#{{ idx + 1 }}</span
                  >
                  <p class="gl-text-neutral-0 gl-font-bold gl-text-500-fixed gl-leading-28 gl-mb-2">
                    {{ languageName(lang[0]) }}
                  </p>
                  <p class="gl-text-neutral-0 gl-text-base gl-leading-20">{{ lang[1] }} files</p>
                </div>
              </div>
            </template>
          </div>
          <div v-else-if="slide.id === 'code-reviews'" class="gl-text-center">
            <svg
              aria-hidden="true"
              class="animate-in gl-text-neutral-0 gl-w-11 gl-h-11 md:gl-w-12 md:gl-h-12 gl-mx-auto gl-mb-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
              <line x1="9" y1="11" x2="13" y2="11" />
            </svg>
            <p class="animate-in gl-text-neutral-0 gl-text-size-h2 gl-leading-28 gl-mb-5">You reviewed</p>
            <div
              class="animate-in gl-text-[6rem] gl-leading-1 md:gl-text-[8rem] md:gl-leading-1 gl-font-[900] gl-text-neutral-0 count-up"
              :data-target="figures.totalReviewedMRs"
            >
              0
            </div>
            <p class="animate-in gl-text-size-h-display gl-leading-36 gl-text-neutral-0 gl-font-bold gl-mt-3">
              merge requests
            </p>
            <div class="animate-in gl-mt-7 gl-bg-alpha-light-8 gl-backdrop-blur gl-rounded-xl gl-p-6 gl-inline-block">
              <div
                class="gl-text-size-h1-xl gl-leading-42 gl-font-bold gl-text-neutral-0 count-up"
                :data-target="figures.totalComments"
              >
                0
              </div>
              <p class="gl-text-neutral-0 gl-mt-3">comments left</p>
            </div>
            <p class="animate-in gl-mt-6 gl-text-neutral-0 gl-text-500-fixed gl-leading-28">
              Helping teammates ship better code! 💪
            </p>
          </div>
          <div v-else-if="slide.id === 'issues-epics'" class="gl-text-center">
            <svg
              aria-hidden="true"
              class="animate-in gl-text-neutral-0 gl-w-11 gl-h-11 md:gl-w-12 md:gl-h-12 gl-mx-auto gl-mb-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path d="M9 11l3 3L22 4" />
              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
            </svg>
            <p class="animate-in gl-text-neutral-0 gl-text-size-h2 gl-leading-28 gl-mb-6">Beyond code, you managed</p>
            <div class="animate-in gl-grid gl-grid-cols-2 gl-gap-6 gl-max-w-62">
              <div class="gl-bg-alpha-light-8 gl-backdrop-blur gl-rounded-xl gl-p-6">
                <div
                  class="gl-text-[3rem] gl-leading-1 md:gl-text-[3.75rem] md:gl-leading-1 gl-font-bold gl-text-neutral-0 count-up"
                  :data-target="figures.totalIssues"
                >
                  0
                </div>
                <p class="gl-text-neutral-0 gl-mt-3">Issues</p>
              </div>
              <div
                class="gl-bg-alpha-light-8 gl-backdrop-blur gl-rounded-xl gl-p-6 gl-flex gl-flex-col gl-justify-center"
              >
                <CapabilityNotice v-if="!capabilities.epics" capability="epics" tone="inverse" />
                <div
                  v-else
                  class="gl-text-[3rem] gl-leading-1 md:gl-text-[3.75rem] md:gl-leading-1 gl-font-bold gl-text-neutral-0 count-up"
                  :data-target="figures.totalEpics"
                >
                  0
                </div>
                <p v-if="capabilities.epics" class="gl-text-neutral-0 gl-mt-3">Epics</p>
              </div>
            </div>
            <p class="animate-in gl-mt-7 gl-text-neutral-0 gl-text-500-fixed gl-leading-28">
              Planning and tracking the big picture! 🎯
            </p>
          </div>
          <div v-else-if="slide.id === 'cycle-time'" class="gl-text-center">
            <svg
              aria-hidden="true"
              class="animate-in gl-text-neutral-0 gl-w-11 gl-h-11 md:gl-w-12 md:gl-h-12 gl-mx-auto gl-mb-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <p class="animate-in gl-text-neutral-0 gl-text-size-h2 gl-leading-28 gl-mb-5">Your average MR cycle time</p>
            <div
              class="animate-in gl-text-[6rem] gl-leading-1 md:gl-text-[8rem] md:gl-leading-1 gl-font-[900] gl-text-neutral-0 count-up"
              :data-target="figures.averageMRCycleTime"
            >
              0
            </div>
            <p class="animate-in gl-text-size-h-display gl-leading-36 gl-text-neutral-0 gl-font-bold gl-mt-3">hours</p>
            <p class="animate-in gl-mt-6 gl-text-neutral-0 gl-text-500-fixed gl-leading-28">
              From opening to merging ⚡
            </p>
            <p class="animate-in gl-mt-5 gl-text-neutral-0 gl-text-base gl-leading-20">
              (Based on {{ figures.totalMergedMRs }} merged MRs)
            </p>
          </div>
          <div v-else-if="slide.id === 'personality'" class="gl-text-center">
            <div class="animate-in gl-flex gl-justify-center gl-gap-5 gl-mb-6">
              <svg
                aria-hidden="true"
                class="gl-text-neutral-0 gl-w-7 gl-h-7 md:gl-w-8 md:gl-h-8"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M12 0L14.59 8.41L23 11L14.59 13.59L12 22L9.41 13.59L1 11L9.41 8.41L12 0Z" />
              </svg>
              <svg
                aria-hidden="true"
                class="gl-text-neutral-0 gl-w-9 gl-h-9 md:gl-w-11 md:gl-h-11"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M12 0L14.59 8.41L23 11L14.59 13.59L12 22L9.41 13.59L1 11L9.41 8.41L12 0Z" />
              </svg>
              <svg
                aria-hidden="true"
                class="gl-text-neutral-0 gl-w-7 gl-h-7 md:gl-w-8 md:gl-h-8"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M12 0L14.59 8.41L23 11L14.59 13.59L12 22L9.41 13.59L1 11L9.41 8.41L12 0Z" />
              </svg>
            </div>
            <p class="animate-in gl-text-neutral-0 gl-text-size-h2 gl-leading-28 gl-mb-5">Your code personality is</p>
            <div class="animate-in gl-text-[6rem] gl-leading-1 gl-mb-5">{{ personality.emoji }}</div>
            <div
              class="animate-in gl-text-[3rem] gl-leading-1 md:gl-text-[3.75rem] md:gl-leading-1 gl-font-[900] gl-text-neutral-0"
            >
              {{ personality.title }}
            </div>
            <p class="animate-in gl-mt-6 gl-text-neutral-0 gl-text-size-h2 gl-leading-28 gl-max-w-62">
              {{ personality.desc }}
            </p>
          </div>
          <div v-else-if="slide.id === 'outro'" class="gl-text-center">
            <svg
              aria-hidden="true"
              class="animate-in gl-text-neutral-0 gl-w-12 gl-h-12 md:gl-w-13 md:gl-h-13 gl-mx-auto gl-mb-3"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
              <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
              <path d="M4 22h16" />
              <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
              <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
              <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
            </svg>
            <div class="animate-in gl-text-[3.75rem] gl-leading-1 gl-mb-5">🎉</div>
            <h2
              class="animate-in gl-text-size-h1-xl gl-leading-42 md:gl-text-[3rem] md:gl-leading-1 gl-font-[900] gl-text-neutral-0 gl-mb-5"
            >
              What a year!
            </h2>
            <p class="animate-in gl-text-size-h2 gl-leading-28 gl-text-neutral-0 gl-max-w-62">
              Thanks for being an amazing contributor. Here's to an even more impactful
              {{ parseInt(gitlabYear, 10) + 1 }}!
            </p>
            <div class="animate-in gl-mt-7 gl-flex gl-flex-col gl-gap-5 gl-items-center gl-justify-center">
              <a
                :href="dashboard"
                class="gl-inline-block gl-px-7 gl-py-5 gl-bg-brand-white gl-text-brand-purple-02p gl-rounded-full gl-font-bold gl-text-500-fixed gl-leading-28 hover:gl-scale-105 gl-transition-transform"
              >
                Explore Full Dashboard →
              </a>
              <a
                :href="linkedInShareUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="gl-inline-flex gl-items-center gl-gap-3 gl-px-6 gl-py-4 bg-[#0A66C2] gl-text-neutral-0 gl-rounded-full gl-font-bold hover:gl-scale-105 gl-transition-transform"
              >
                <svg aria-hidden="true" class="gl-w-5 gl-h-5" viewBox="0 0 24 24" fill="currentColor">
                  <path
                    d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"
                  />
                </svg>
                Share on LinkedIn
              </a>
            </div>
            <p class="animate-in gl-mt-7 gl-text-neutral-0 gl-text-base gl-leading-20">
              GitLab Rebased {{ gitlabYear }} • @{{ userInfo.username }}
            </p>
          </div>
        </div>
      </SwiperSlide>
    </Swiper>

    <div class="gl-absolute gl-inset-0 gl-z-2 gl-flex gl-pointer-events-none">
      <button
        type="button"
        tabindex="-1"
        class="gl-w-1/3 gl-h-full gl-pointer-events-auto"
        aria-label="Previous slide"
        @click="prevSlide"
      />
      <div class="gl-w-1/3 gl-h-full" />
      <button
        type="button"
        tabindex="-1"
        class="gl-w-1/3 gl-h-full gl-pointer-events-auto"
        aria-label="Next slide"
        @click="nextSlide"
      />
    </div>
  </div>
</template>

<style scoped>
.rebased-container {
  touch-action: pan-y;
  user-select: none;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

:deep(.swiper) {
  width: 100%;
  height: 100%;
}

:deep(.swiper-slide) {
  overflow: hidden;
}

.tanuki-icon {
  animation: float 2.5s ease-in-out infinite;
  filter: drop-shadow(0 4px 12px var(--gl-color-alpha-light-36));
}

@keyframes float {
  0%,
  100% {
    transform: translateY(0) rotate(0deg);
  }
  25% {
    transform: translateY(-6px) rotate(2deg);
  }
  75% {
    transform: translateY(-6px) rotate(-2deg);
  }
}
</style>
