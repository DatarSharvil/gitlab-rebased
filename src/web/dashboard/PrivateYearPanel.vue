<script setup lang="ts">
import { formatDay } from '../components/months';
import type { Subject } from '../components/pageView';
import RebasedAvatar from '../components/rebased/RebasedAvatar.vue';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import RebasedIcon from '../components/rebased/RebasedIcon.vue';
import { FORK_LINE } from '../index/privateYear';
import type { YourYear } from './dashboardLayout';

const { userInfo, yourYear, gitlabYear } = defineProps<{
  userInfo: Pick<Subject, 'username' | 'name' | 'avatarUrl'>;
  yourYear: YourYear;
  gitlabYear: string;
}>();
</script>

<template>
  <RebasedCard :title="`Your ${gitlabYear}`" :description="`Your ${yourYear.ordinal} year on GitLab`">
    <div class="gl-grid gl-grid-cols-1 gl-gap-7 lg:gl-grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div class="gl-flex gl-items-center gl-gap-5">
        <RebasedAvatar :entity-name="userInfo.name" :src="userInfo.avatarUrl" :size="64" />
        <div class="gl-min-w-0">
          <p class="gl-m-0 gl-text-lg gl-leading-24 gl-font-bold gl-text-strong">{{ userInfo.name }}</p>
          <p class="gl-m-0 gl-font-monospace gl-text-sm gl-text-subtle">@{{ userInfo.username }}</p>
          <p class="gl-mt-2 gl-mb-0 gl-text-base gl-leading-20 gl-text-default">
            On GitLab since {{ yourYear.joinedOn }}
          </p>
        </div>
      </div>

      <dl class="gl-m-0 gl-grid gl-grid-cols-1 gl-gap-5 sm:gl-grid-cols-3">
        <div v-for="fact in yourYear.facts" :key="fact.label" class="gl-flex gl-flex-col-reverse">
          <dt class="gl-font-monospace gl-text-sm gl-font-normal gl-text-subtle">{{ fact.label }}</dt>
          <dd class="gl-m-0 gl-text-size-h2 gl-leading-28 gl-font-semibold gl-text-strong">{{ fact.value }}</dd>
        </div>
      </dl>
    </div>

    <RebasedCard
      v-if="yourYear.award"
      variant="subtle"
      padding="compact"
      class="gl-mt-7 gl-flex gl-items-start gl-gap-3"
    >
      <RebasedAvatar :entity-name="yourYear.award.name" :src="yourYear.award.avatarUrl" :size="48" />
      <div class="gl-min-w-0">
        <span class="gl-text-base gl-leading-20 gl-font-semibold gl-text-strong">{{ yourYear.award.name }}</span>
        <p class="gl-mt-1 gl-mb-0 gl-text-sm gl-leading-16 gl-text-subtle">
          Awarded {{ formatDay(yourYear.award.awardedAt) }} by {{ yourYear.award.groupFullPath }}
        </p>
      </div>
    </RebasedCard>

    <p class="gl-mt-7 gl-mb-0 gl-border-t gl-border-t-default gl-pt-5 gl-text-base gl-leading-20 gl-text-subtle">
      {{ FORK_LINE.before }}<code>{{ FORK_LINE.setting }}</code>{{ FORK_LINE.after }}
      <a :href="FORK_LINE.href" target="_blank" rel="noopener noreferrer" class="kit-link">
        {{ FORK_LINE.link }} <RebasedIcon name="external-link" :size="12" />
      </a>
    </p>
  </RebasedCard>
</template>
