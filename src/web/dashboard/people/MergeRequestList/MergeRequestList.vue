<script setup lang="ts">
import type { RunCapabilities } from '~/shared/capabilities';
import RebasedCard from '../../../components/RebasedCard/RebasedCard.vue';
import RebasedIcon from '../../../components/RebasedIcon/RebasedIcon.vue';
import { pluralize } from '../../../components/utils';

defineProps<{
  title: string;
  instanceUrl: string;
  mergeRequests: {
    webUrl: string;
    title: string;
    authorUsername: string;
    mergedAt?: string | null;
    totalLinesAdded: number;
    totalLinesDeleted: number;
  }[];
  capabilities: RunCapabilities;
}>();
</script>

<template>
  <div class="gl-border-1 gl-border-default gl-rounded-lg">
    <details class="group [&_summary::-webkit-details-marker]:gl-hidden">
      <summary
        class="gl-flex gl-items-center gl-justify-between gl-gap-3 gl-p-3 gl-action-neutral-colors gl-rounded-lg gl-text-base gl-leading-20 gl-cursor-pointer focus-visible:gl-focus gl-transition-colors gl-duration-medium"
      >
        <div class="gl-flex gl-items-center gl-min-w-0">
          <span class="gl-font-semibold gl-text-strong gl-truncate">{{ title }}</span>
          <span class="gl-ml-3 gl-text-subtle gl-flex-shrink-0">
            ({{ pluralize(mergeRequests.length, 'merge request') }})
          </span>
        </div>
        <RebasedIcon
          name="chevron-down"
          class="gl-transition-transform group-open:gl-rotate-180 gl-text-default gl-flex-shrink-0"
        />
      </summary>
      <div class="gl-p-3 gl-space-y-3">
        <RebasedCard v-for="mr in mergeRequests" :key="mr.webUrl" variant="subtle" padding="compact">
          <div class="gl-flex gl-flex-col gl-gap-2">
            <a
              :href="mr.webUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="gl-text-base gl-leading-20 gl-text-link hover:gl-underline gl-wrap-break-word gl-font-semibold"
            >
              {{ mr.title }}
            </a>
            <div class="gl-flex gl-flex-wrap gl-gap-3 gl-text-sm gl-leading-16 gl-text-subtle gl-items-center">
              <a
                :href="`${instanceUrl}/${mr.authorUsername}`"
                target="_blank"
                rel="noopener noreferrer"
                class="gl-text-link hover:gl-underline"
              >
                @{{ mr.authorUsername }}
              </a>
              <span>•</span>
              <span>{{ mr.mergedAt ? new Date(mr.mergedAt).toLocaleDateString() : 'Not merged' }}</span>
              <template v-if="capabilities.diffStats">
                <span>•</span>
                <span class="gl-flex gl-items-center gl-gap-2">
                  <span class="gl-text-success">+{{ mr.totalLinesAdded }}</span>
                  <span class="gl-text-danger">-{{ mr.totalLinesDeleted }}</span>
                </span>
              </template>
            </div>
          </div>
        </RebasedCard>
      </div>
    </details>
  </div>
</template>
