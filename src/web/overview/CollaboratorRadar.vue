<script setup lang="ts">
import { RadarChart } from 'echarts/charts';
import { LegendComponent, RadarComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import { legend } from '../components/charts';
import { useChart } from '../components/composables/useChart';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import { type AuthoredCollaboration, topCollaborators } from './collaboratorScores';

const props = defineProps<{
  publicAuthoredMergeRequests: AuthoredCollaboration[];
  publicReviewedMergeRequests: { authorUsername: string }[];
  username: string;
}>();

const { colors, theme } = useChart([RadarChart, TitleComponent, TooltipComponent, LegendComponent, RadarComponent]);

const collaborators = computed(() =>
  topCollaborators(props.publicAuthoredMergeRequests, props.publicReviewedMergeRequests, props.username),
);

const radarOption = computed(() => {
  if (collaborators.value.length === 0) {
    return {
      title: {
        text: 'No collaboration data yet',
        left: 'center',
        top: 'center',
        textStyle: { color: colors.value.axisText },
      },
    };
  }

  const maxReviews = Math.max(...collaborators.value.map((c) => c.reviews), 1);
  const maxCoauthored = Math.max(...collaborators.value.map((c) => c.coauthored), 1);
  const maxComments = Math.max(...collaborators.value.map((c) => c.comments), 1);

  return {
    tooltip: {},
    legend: legend({ fontSize: 10, scroll: true }),
    radar: {
      indicator: [
        { name: 'Reviews', max: maxReviews },
        { name: 'Co-authored', max: maxCoauthored },
        { name: 'Comments', max: maxComments },
      ],
      radius: '60%',
      center: ['50%', '45%'],
    },
    series: [
      {
        type: 'radar',
        data: collaborators.value.map((c, i) => ({
          value: [c.reviews, c.coauthored, c.comments],
          name: c.username,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { width: 2 },
          areaStyle: { opacity: 0.2 },
          animationDuration: 1500 + i * 200,
          animationEasing: 'elasticOut',
        })),
      },
    ],
    color: colors.value.categorical.map(({ fill }) => fill),
  };
});
</script>

<template>
  <RebasedCard title="Top collaborators" description="People you work with most" class="gl-h-full gl-flex gl-flex-col">
    <div class="gl-flex-1 gl-min-h-37">
      <VChart :theme="theme" :option="radarOption" autoresize class="gl-w-full gl-h-full" />
    </div>

    <div class="gl-mt-5 gl-space-y-3">
      <div
        v-for="(collab, index) in collaborators.slice(0, 3)"
        :key="collab.username"
        class="gl-flex gl-items-center gl-gap-4 gl-p-3 gl-rounded-lg gl-bg-subtle"
      >
        <div
          class="gl-w-7 gl-h-7 gl-rounded-full gl-bg-strong gl-flex gl-items-center gl-justify-center gl-text-strong gl-text-base gl-leading-20 gl-font-bold"
        >
          {{ index + 1 }}
        </div>
        <div class="gl-flex-1 gl-min-w-0">
          <div class="gl-text-base gl-leading-20 gl-font-semibold gl-text-strong gl-truncate">
            @{{ collab.username }}
          </div>
          <div class="gl-text-sm gl-leading-16 gl-text-subtle">
            {{ collab.reviews }} reviews · {{ collab.comments }} comments
          </div>
        </div>
      </div>
    </div>
  </RebasedCard>
</template>
