<script setup lang="ts" generic="Listed extends { webUrl: string; title: string; authorUsername: string }">
import { computed, ref } from 'vue';
import RebasedCard from './rebased/RebasedCard.vue';
import RebasedIcon from './rebased/RebasedIcon.vue';
import { pluralize } from './utils';

const props = defineProps<{
  title: string;
  instanceUrl: string;
  records: Listed[];
  withheld: number;
  noun: string;
  privateNoun: string;
}>();

const emit = defineEmits<{ toggle: [open: boolean] }>();

defineSlots<{ details(props: { record: Listed }): unknown }>();

const isOpen = ref(false);

const handleToggle = (e: Event) => {
  const details = e.target as HTMLDetailsElement;
  isOpen.value = details.open;
  emit('toggle', details.open);
};

const summaryLabel = computed(() => pluralize(props.records.length + props.withheld, props.noun));

const privateLabel = computed(() => pluralize(props.withheld, props.privateNoun));
</script>

<template>
  <div class="gl-border-1 gl-border-default gl-rounded-lg">
    <details class="group [&_summary::-webkit-details-marker]:gl-hidden" @toggle="handleToggle">
      <summary
        class="gl-flex gl-items-center gl-justify-between gl-gap-3 gl-p-3 gl-bg-subtle gl-rounded-lg gl-text-base gl-leading-20 gl-cursor-pointer hover:bg-(--gl-action-neutral-background-color-hover) focus-visible:gl-focus gl-transition-all gl-duration-medium"
      >
        <div class="gl-flex gl-items-center gl-min-w-0">
          <span class="gl-font-semibold gl-text-strong gl-truncate">{{ title }}</span>
          <span class="gl-ml-3 gl-text-subtle gl-flex-shrink-0">({{ summaryLabel }})</span>
        </div>
        <RebasedIcon
          name="chevron-down"
          class="gl-transition-transform group-open:gl-rotate-180 gl-text-default gl-flex-shrink-0"
        />
      </summary>
      <div
        class="gl-p-3 gl-space-y-3 gl-overflow-hidden gl-transition-all gl-duration-[300ms] gl-ease"
        :class="{ 'gl-h-0': !isOpen, 'gl-h-auto': isOpen }"
      >
        <RebasedCard v-for="record in records" :key="record.webUrl" variant="subtle" padding="compact">
          <div class="gl-flex gl-flex-col gl-gap-2">
            <a
              :href="record.webUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="gl-text-base gl-leading-20 gl-text-link hover:gl-underline gl-wrap-break-word gl-font-semibold"
            >
              {{ record.title }}
            </a>
            <div class="gl-flex gl-flex-wrap gl-gap-3 gl-text-sm gl-leading-16 gl-text-subtle gl-items-center">
              <a
                :href="`${instanceUrl}/${record.authorUsername}`"
                target="_blank"
                rel="noopener noreferrer"
                class="gl-text-link hover:gl-underline"
              >
                @{{ record.authorUsername }}
              </a>
              <span>•</span>
              <slot name="details" :record="record" />
            </div>
          </div>
        </RebasedCard>
        <div v-if="withheld" class="gl-p-4 gl-bg-section gl-rounded-lg">
          <span class="gl-text-sm gl-leading-16 gl-text-subtle">{{ privateLabel }}</span>
        </div>
      </div>
    </details>
  </div>
</template>
