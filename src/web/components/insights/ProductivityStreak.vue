<script setup lang="ts">
import { gsap } from 'gsap';
import { computed, onMounted, ref } from 'vue';
import { type ActivitySources, streakFigures } from '../../figures/activity';

const props = defineProps<ActivitySources & { gitlabYear: string }>();

const containerRef = ref<HTMLElement | null>(null);
const animatedStreak = ref(0);
const animatedCurrent = ref(0);

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The day the reader opened the page, which is what makes the current streak current. A report of
// a year gone by is read long after it closed, and the module clamps to the year's end.
const figures = computed(() => streakFigures(props, props.gitlabYear, new Date()));

// UTC, like the day keys the figures are folded from: a local rendering of one moves a day west
// of UTC, so the range under the streak would name a day the streak does not cover.
const formatDate = (day: string) =>
  day
    ? new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    : '';

onMounted(() => {
  if (containerRef.value) {
    gsap.fromTo(
      containerRef.value,
      { opacity: 0, y: 30 },
      { opacity: 1, y: 0, duration: 0.8, ease: 'power2.out', delay: 0.1 },
    );
  }

  // Animate numbers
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
  <div ref="containerRef" class="p-6 h-full">
    <h2 class="text-xl font-bold text-neutral-900 dark:text-white mb-1">Productivity Streak</h2>
    <p class="text-sm text-neutral-500 dark:text-neutral-400 mb-6">Your longest consecutive contribution days</p>

    <div class="flex flex-col items-center justify-center py-4">
      <!-- Fire animation for streak -->
      <div class="relative mb-4">
        <div class="text-6xl animate-bounce-slow">🔥</div>
        <div class="absolute -top-2 -right-2 text-2xl animate-pulse">✨</div>
      </div>

      <div class="text-6xl font-black text-transparent bg-clip-text bg-gradient-to-r from-orange-500 to-red-500 mb-2">
        {{ animatedStreak }} days
      </div>

      <div class="text-sm text-neutral-500 dark:text-neutral-400 mb-6">
        <span v-if="figures.longest.from && figures.longest.to">
          {{ formatDate(figures.longest.from) }} - {{ formatDate(figures.longest.to) }}
        </span>
      </div>
    </div>

    <!-- Additional Stats -->
    <div class="mt-6 space-y-3">
      <!-- Current Streak -->
      <div
        class="flex items-center justify-between p-3 rounded-lg bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-900/30 dark:to-orange-900/30 border border-amber-200 dark:border-amber-800"
      >
        <div class="flex items-center gap-3">
          <div class="text-2xl">⚡</div>
          <div>
            <div class="text-xs text-neutral-500 dark:text-neutral-400">Current Streak</div>
            <div class="text-sm font-bold text-neutral-900 dark:text-white">
              <span v-if="figures.current.days">
                {{ formatDate(figures.current.from) }} - {{ formatDate(figures.current.to) }}
              </span>
              <span v-else>None running</span>
            </div>
          </div>
        </div>
        <div class="text-right">
          <div class="text-lg font-bold text-amber-600 dark:text-amber-400">{{ animatedCurrent }}</div>
          <div class="text-xs text-neutral-500 dark:text-neutral-400">days</div>
        </div>
      </div>

      <!-- Busiest Day -->
      <div
        class="flex items-center justify-between p-3 rounded-lg bg-gradient-to-r from-orange-50 to-red-50 dark:from-orange-900/30 dark:to-red-900/30 border border-orange-200 dark:border-orange-800"
      >
        <div class="flex items-center gap-3">
          <div class="text-2xl">📅</div>
          <div>
            <div class="text-xs text-neutral-500 dark:text-neutral-400">Favorite Day</div>
            <div class="text-sm font-bold text-neutral-900 dark:text-white">
              {{ DAY_NAMES[figures.busiestWeekday.weekday] }}
            </div>
          </div>
        </div>
        <div class="text-right">
          <div class="text-lg font-bold text-orange-600 dark:text-orange-400">
            {{ figures.busiestWeekday.contributions }}
          </div>
          <div class="text-xs text-neutral-500 dark:text-neutral-400">contributions</div>
        </div>
      </div>

      <!-- Most Productive Month -->
      <div
        class="flex items-center justify-between p-3 rounded-lg bg-gradient-to-r from-purple-50 to-indigo-50 dark:from-purple-900/30 dark:to-indigo-900/30 border border-purple-200 dark:border-purple-800"
      >
        <div class="flex items-center gap-3">
          <div class="text-2xl">🗓️</div>
          <div>
            <div class="text-xs text-neutral-500 dark:text-neutral-400">Top Month</div>
            <div class="text-sm font-bold text-neutral-900 dark:text-white">
              {{ MONTH_NAMES[figures.busiestMonth.month] }}
            </div>
          </div>
        </div>
        <div class="text-right">
          <div class="text-lg font-bold text-purple-600 dark:text-purple-400">
            {{ figures.busiestMonth.activeDays }}
          </div>
          <div class="text-xs text-neutral-500 dark:text-neutral-400">days</div>
        </div>
      </div>

      <!-- Consistency -->
      <div
        class="flex items-center justify-between p-3 rounded-lg bg-gradient-to-r from-emerald-50 to-green-50 dark:from-emerald-900/30 dark:to-green-900/30 border border-emerald-200 dark:border-emerald-800"
      >
        <div class="flex items-center gap-3">
          <div class="text-2xl">📊</div>
          <div>
            <div class="text-xs text-neutral-500 dark:text-neutral-400">Consistency</div>
            <div class="text-sm font-bold text-neutral-900 dark:text-white">
              {{ figures.consistencyPercent }}% of year
            </div>
          </div>
        </div>
        <div class="text-right">
          <div class="text-lg font-bold text-emerald-600 dark:text-emerald-400">
            {{ figures.activeDays }}
          </div>
          <div class="text-xs text-neutral-500 dark:text-neutral-400">active days</div>
        </div>
      </div>
    </div>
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
