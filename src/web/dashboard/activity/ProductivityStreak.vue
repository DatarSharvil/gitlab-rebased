<script setup lang="ts">
import { computed } from 'vue';
import CountUp from '../../components/countup/CountUp.vue';
import { easeOutQuad } from '../../components/countup/countUp';
import { MONTH_ABBREVIATIONS } from '../../components/months';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import { type ActivitySources, streakFigures } from '../../figures/activity';

const props = defineProps<ActivitySources & { gitlabYear: string; lastUpdated: string }>();

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const figures = computed(() => streakFigures(props, props.gitlabYear, new Date(props.lastUpdated)));

const formatDate = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
</script>

<template>
  <RebasedCard
    variant="unboxed"
    title="Productivity streak"
    description="Your longest consecutive contribution days"
    class="gl-h-full"
  >
    <div class="gl-flex gl-flex-col gl-items-center gl-justify-center gl-py-5">
      <div class="gl-relative gl-mb-5">
        <div class="gl-text-[3.75rem] gl-leading-52 motion-safe:animate-bounce-slow">🔥</div>
        <div class="gl-absolute -gl-top-3 -gl-right-3 gl-text-700-fixed gl-leading-32">✨</div>
      </div>

      <div class="gl-text-[3.75rem] gl-leading-52 gl-font-bold gl-text-strong gl-mb-3">
        <CountUp :end-val="figures.longest.days" :duration="2" :ease="easeOutQuad" />
        days
      </div>

      <div class="gl-text-base gl-leading-20 gl-text-subtle gl-mb-5">
        <span v-if="figures.longest.days">
          {{ formatDate(figures.longest.from) }}
          - {{ formatDate(figures.longest.to) }}
        </span>
      </div>
    </div>

    <div class="gl-mt-5 gl-space-y-4">
      <RebasedCard variant="warning" padding="compact" class="gl-flex gl-items-center gl-justify-between">
        <div class="gl-flex gl-items-center gl-gap-4">
          <div class="gl-text-700-fixed gl-leading-32">⚡</div>
          <div>
            <div class="gl-text-sm gl-leading-16 gl-text-subtle">Current streak</div>
            <div class="gl-text-base gl-leading-20 gl-font-bold gl-text-strong">
              <span v-if="figures.current.days">
                {{ formatDate(figures.current.from) }}
                - {{ formatDate(figures.current.to) }}
              </span>
              <span v-else>None running</span>
            </div>
          </div>
        </div>
        <div class="gl-text-right">
          <div class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-feedback-warning">
            <CountUp :end-val="figures.current.days" :duration="1.5" :delay="0.5" :ease="easeOutQuad" />
          </div>
          <div class="gl-text-sm gl-leading-16 gl-text-subtle">days</div>
        </div>
      </RebasedCard>

      <RebasedCard variant="warning" padding="compact" class="gl-flex gl-items-center gl-justify-between">
        <div class="gl-flex gl-items-center gl-gap-4">
          <div class="gl-text-700-fixed gl-leading-32">📅</div>
          <div>
            <div class="gl-text-sm gl-leading-16 gl-text-subtle">Favorite day</div>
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
            <div class="gl-text-sm gl-leading-16 gl-text-subtle">Top month</div>
            <div class="gl-text-base gl-leading-20 gl-font-bold gl-text-strong">
              {{ MONTH_ABBREVIATIONS[figures.busiestMonth.month] }}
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
              {{ figures.consistencyPercent }}% of the year{{ figures.yearSoFar ? ' so far' : '' }}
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
</template>
