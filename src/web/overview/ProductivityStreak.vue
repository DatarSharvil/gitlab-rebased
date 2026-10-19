<script setup lang="ts">
import { gsap } from 'gsap';
import { computed, onMounted, ref } from 'vue';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import { type ActivitySources, streakFigures } from '../figures/activity';
import { useFadeIn } from './useFadeIn';

const props = defineProps<ActivitySources & { gitlabYear: string }>();

useFadeIn('container', 0.1);
const animatedStreak = ref(0);
const animatedCurrent = ref(0);

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const figures = computed(() => streakFigures(props, props.gitlabYear, new Date()));

const formatDate = (day: string) =>
  day
    ? new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    : '';

onMounted(() => {
  gsap.to(animatedStreak, {
    value: figures.value.longest.days,
    duration: 2,
    ease: 'power2.out',
    onUpdate: () => {
      animatedStreak.value = Math.round(animatedStreak.value);
    },
  });

  gsap.to(animatedCurrent, {
    value: figures.value.current.days,
    duration: 1.5,
    ease: 'power2.out',
    delay: 0.5,
    onUpdate: () => {
      animatedCurrent.value = Math.round(animatedCurrent.value);
    },
  });
});
</script>

<template>
  <div ref="container" class="gl-h-full">
    <RebasedCard title="Productivity Streak" description="Your longest consecutive contribution days" class="gl-h-full">
      <div class="gl-flex gl-flex-col gl-items-center gl-justify-center gl-py-5">
        <div class="gl-relative gl-mb-5">
          <div class="gl-text-[3.75rem] gl-leading-52 animate-bounce-slow">🔥</div>
          <div class="gl-absolute -gl-top-3 -gl-right-3 gl-text-700-fixed gl-leading-32">✨</div>
        </div>

        <div class="gl-text-[3.75rem] gl-leading-52 gl-font-[900] gl-text-strong gl-mb-3">
          {{ animatedStreak }} days
        </div>

        <div class="gl-text-base gl-leading-20 gl-text-subtle gl-mb-5">
          <span v-if="figures.longest.from && figures.longest.to">
            {{ formatDate(figures.longest.from) }} - {{ formatDate(figures.longest.to) }}
          </span>
        </div>
      </div>

      <div class="gl-mt-5 gl-space-y-4">
        <RebasedCard variant="warning" padding="compact" class="gl-flex gl-items-center gl-justify-between">
          <div class="gl-flex gl-items-center gl-gap-4">
            <div class="gl-text-700-fixed gl-leading-32">⚡</div>
            <div>
              <div class="gl-text-sm gl-leading-16 gl-text-subtle">Current Streak</div>
              <div class="gl-text-base gl-leading-20 gl-font-bold gl-text-strong">
                <span v-if="figures.current.days">
                  {{ formatDate(figures.current.from) }} - {{ formatDate(figures.current.to) }}
                </span>
                <span v-else>None running</span>
              </div>
            </div>
          </div>
          <div class="gl-text-right">
            <div class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-feedback-warning">
              {{ animatedCurrent }}
            </div>
            <div class="gl-text-sm gl-leading-16 gl-text-subtle">days</div>
          </div>
        </RebasedCard>

        <RebasedCard variant="warning" padding="compact" class="gl-flex gl-items-center gl-justify-between">
          <div class="gl-flex gl-items-center gl-gap-4">
            <div class="gl-text-700-fixed gl-leading-32">📅</div>
            <div>
              <div class="gl-text-sm gl-leading-16 gl-text-subtle">Favorite Day</div>
              <div class="gl-text-base gl-leading-20 gl-font-bold gl-text-strong">
                {{ DAY_NAMES[figures.busiestWeekday.weekday] }}
              </div>
            </div>
          </div>
          <div class="gl-text-right">
            <div class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-feedback-warning">
              {{ figures.busiestWeekday.contributions }}
            </div>
            <div class="gl-text-sm gl-leading-16 gl-text-subtle">contributions</div>
          </div>
        </RebasedCard>

        <RebasedCard variant="brand" padding="compact" class="gl-flex gl-items-center gl-justify-between">
          <div class="gl-flex gl-items-center gl-gap-4">
            <div class="gl-text-700-fixed gl-leading-32">🗓️</div>
            <div>
              <div class="gl-text-sm gl-leading-16 gl-text-subtle">Top Month</div>
              <div class="gl-text-base gl-leading-20 gl-font-bold gl-text-strong">
                {{ MONTH_NAMES[figures.busiestMonth.month] }}
              </div>
            </div>
          </div>
          <div class="gl-text-right">
            <div class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-feedback-brand">
              {{ figures.busiestMonth.activeDays }}
            </div>
            <div class="gl-text-sm gl-leading-16 gl-text-subtle">days</div>
          </div>
        </RebasedCard>

        <RebasedCard variant="success" padding="compact" class="gl-flex gl-items-center gl-justify-between">
          <div class="gl-flex gl-items-center gl-gap-4">
            <div class="gl-text-700-fixed gl-leading-32">📊</div>
            <div>
              <div class="gl-text-sm gl-leading-16 gl-text-subtle">Consistency</div>
              <div class="gl-text-base gl-leading-20 gl-font-bold gl-text-strong">
                {{ figures.consistencyPercent }}% of year
              </div>
            </div>
          </div>
          <div class="gl-text-right">
            <div class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-feedback-success">
              {{ figures.activeDays }}
            </div>
            <div class="gl-text-sm gl-leading-16 gl-text-subtle">active days</div>
          </div>
        </RebasedCard>
      </div>
    </RebasedCard>
  </div>
</template>

<style scoped>
@keyframes bounce-slow {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-10px);
  }
}

.animate-bounce-slow {
  animation: bounce-slow 2s ease-in-out infinite;
}
</style>
