<script setup lang="ts">
import { computed } from 'vue';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import RebasedAvatar from '../../components/rebased/RebasedAvatar.vue';
import RebasedBadge from '../../components/rebased/RebasedBadge.vue';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import { pluralize } from '../../components/utils';
import { type AwardSources, achievementFigures } from '../../figures/achievements';

const props = defineProps<{
  awards?: AwardSources;
  gitlabYear: string;
  instanceUrl: string;
}>();

const figures = computed(() => props.awards && achievementFigures(props.awards, props.gitlabYear, props.instanceUrl));

const description = computed(
  () => figures.value && `${pluralize(figures.value.total, 'award')} in ${props.gitlabYear}`,
);

const privateLine = computed(() => {
  const count = figures.value?.privateCount ?? 0;
  const howMany = figures.value?.achievements.length ? `${count} more` : pluralize(count, 'award');
  return `${howMany} from ${count === 1 ? 'a group that isn’t' : 'groups that aren’t'} public.`;
});

const dateOf = (instant: string) =>
  new Date(instant).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
</script>

<template>
  <RebasedCard title="Achievements" :description="description">
    <CapabilityNotice v-if="!figures" capability="achievements" />

    <template v-else>
      <div
        v-if="figures.contributorLevel"
        class="gl-mb-5 gl-flex gl-flex-wrap gl-items-baseline gl-gap-x-3 gl-gap-y-1 gl-rounded-base gl-bg-subtle gl-p-4"
      >
        <span class="gl-text-lg gl-leading-24 gl-font-bold gl-text-strong"
          >Level {{ figures.contributorLevel.level }} Contributor</span
        >
        <span class="gl-text-sm gl-text-subtle">
          Contributor level held since {{ dateOf(figures.contributorLevel.awardedAt) }}
        </span>
      </div>

      <ul v-if="figures.achievements.length" class="gl-grid gl-grid-cols-1 md:gl-grid-cols-2 gl-gap-5">
        <li
          v-for="achievement in figures.achievements"
          :key="`${achievement.groupFullPath}/${achievement.name}`"
          class="gl-flex gl-items-start gl-gap-3"
        >
          <RebasedAvatar :entity-name="achievement.name" :src="achievement.avatarUrl" :size="48" />
          <div class="gl-min-w-0">
            <div class="gl-flex gl-flex-wrap gl-items-center gl-gap-2">
              <span class="gl-text-base gl-leading-20 gl-font-semibold gl-text-strong gl-wrap-break-word">
                {{ achievement.name }}
              </span>
              <RebasedBadge v-if="achievement.count > 1" :aria-label="`Awarded ${achievement.count} times`">
                ×{{ achievement.count }}
              </RebasedBadge>
            </div>
            <p
              v-if="achievement.description"
              class="gl-mt-1 gl-mb-0 gl-text-sm gl-leading-16 gl-wrap-break-word gl-line-clamp-2"
              :title="achievement.description"
            >
              {{ achievement.description }}
            </p>
            <p class="gl-mt-1 gl-mb-0 gl-text-sm gl-leading-16 gl-text-subtle gl-wrap-break-word">
              {{ achievement.count > 1 ? 'Last awarded' : 'Awarded' }} {{ dateOf(achievement.awardedAt) }} by
              <a
                :href="`${instanceUrl}/${achievement.groupFullPath}`"
                target="_blank"
                rel="noopener noreferrer"
                class="gl-text-link hover:gl-underline"
                >{{
                  achievement.groupFullPath
                }}</a
              >
            </p>
          </div>
        </li>
      </ul>
      <p v-else-if="!figures.privateCount" class="gl-mb-0 gl-text-base gl-leading-20 gl-text-subtle">
        No achievements awarded in {{ gitlabYear }}.
      </p>

      <p v-if="figures.privateCount" class="gl-mt-5 gl-mb-0 gl-text-base gl-leading-20 gl-text-subtle">
        {{ privateLine }}
      </p>
    </template>
  </RebasedCard>
</template>
