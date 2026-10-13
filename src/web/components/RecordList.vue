<script setup lang="ts" generic="Listed extends { webUrl: string; title: string; authorUsername: string }">
import { computed, ref } from 'vue';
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
  <div class="gl-border-1 gl-border-default">
    <details class="group [&_summary::-webkit-details-marker]:gl-hidden" @toggle="handleToggle">
      <summary
        class="gl-flex gl-items-center gl-justify-between gl-p-3 sm:gl-p-4 gl-bg-subtle gl-rounded-base gl-cursor-pointer hover:bg-(--gl-action-neutral-background-color-hover) focus-visible:gl-focus gl-transition-all gl-duration-medium"
      >
        <div class="gl-flex gl-items-center gl-min-w-0">
          <span
            class="gl-font-bold gl-text-strong gl-truncate gl-text-base gl-leading-20 sm:gl-text-lg sm:gl-leading-24"
            >{{ title }}</span
          >
          <span
            class="gl-ml-3 gl-text-subtle gl-flex-shrink-0 gl-text-sm gl-leading-16 sm:gl-text-base sm:gl-leading-20"
            >({{ summaryLabel }})</span
          >
        </div>
        <svg
          aria-hidden="true"
          class="gl-w-5 gl-h-5 sm:gl-w-6 sm:gl-h-6 gl-transition-transform group-open:gl-rotate-180 gl-text-default gl-flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </summary>
      <div
        class="gl-mt-2 gl-p-3 sm:gl-p-4 gl-space-y-4 sm:gl-space-y-5 gl-overflow-hidden gl-transition-all gl-duration-[300ms] gl-ease"
        :class="{ 'gl-h-0': !isOpen, 'gl-h-auto': isOpen }"
      >
        <div
          v-for="record in records"
          :key="record.webUrl"
          class="gl-p-4 sm:gl-p-5 gl-bg-subtle gl-rounded-lg gl-border-1 gl-border-default hover:gl-border-strong hover:gl-shadow-md gl-transition-all gl-duration-medium"
        >
          <div class="gl-flex gl-flex-col gl-gap-3 sm:gl-gap-4">
            <a
              :href="record.webUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="gl-text-base gl-leading-20 sm:gl-text-lg sm:gl-leading-24 gl-text-link hover:gl-underline gl-wrap-break-word gl-font-semibold"
            >
              {{ record.title }}
            </a>
            <div
              class="gl-flex gl-flex-wrap gl-gap-3 sm:gl-gap-5 gl-text-sm gl-leading-16 sm:gl-text-base sm:gl-leading-20 gl-text-subtle gl-items-center"
            >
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
        </div>
        <div v-if="withheld" class="gl-p-4 sm:gl-p-5 gl-bg-section gl-rounded-lg">
          <span class="gl-text-sm gl-leading-16 sm:gl-text-base sm:gl-leading-20 gl-text-subtle">{{
            privateLabel
          }}</span>
        </div>
      </div>
    </details>
  </div>
</template>
