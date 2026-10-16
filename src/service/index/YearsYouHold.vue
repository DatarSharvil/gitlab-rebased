<script setup lang="ts">
import { ref } from 'vue';
import { failureIn } from '../authorising/authorisation';
import { takeDownYourYear, type YearHeld } from '../serving/yourYears';

interface Props {
  years: readonly YearHeld[];
}

defineProps<Props>();

const emit = defineEmits<{ takenDown: [year: string] }>();

const confirming = ref<string>();

const takingDown = ref(false);

const failure = ref<string>();

const takeDown = async (year: string): Promise<void> => {
  failure.value = undefined;
  takingDown.value = true;
  try {
    await takeDownYourYear(year);
    emit('takenDown', year);
  } catch (cause) {
    failure.value = failureIn(cause);
  } finally {
    confirming.value = undefined;
    takingDown.value = false;
  }
};
</script>

<template>
  <details class="group gl-mt-5">
    <summary
      class="gl-inline-flex gl-cursor-pointer gl-list-none gl-items-center gl-gap-3 gl-rounded-lg bg-(--gl-button-confirm-primary-background-color-default) gl-px-5 gl-py-3 gl-text-base gl-leading-20 gl-font-bold text-(--gl-button-confirm-primary-foreground-color-default) hover:bg-(--gl-button-confirm-primary-background-color-hover)"
    >
      My years ({{ years.length }})
      <span aria-hidden="true" class="gl-transition-transform group-open:gl-rotate-180">▾</span>
    </summary>
    <ul class="gl-mt-3 gl-divide-y divide-(--gl-border-color-default) gl-rounded-lg gl-border-1 gl-border-default">
      <li
        v-for="held of years"
        :key="held.year"
        class="gl-flex gl-items-center gl-gap-4 gl-px-5 gl-py-3 gl-text-base gl-leading-20"
      >
        <a :href="held.at" class="gl-font-bold gl-text-link">Open my {{ held.year }}</a>
        <span v-if="confirming === held.year" class="gl-ml-auto gl-flex gl-items-center gl-gap-3">
          <span class="gl-text-subtle">Delete {{ held.year }}?</span>
          <button
            type="button"
            class="gl-rounded-md bg-(--gl-button-danger-primary-background-color-default) gl-px-3 gl-py-2 gl-font-bold text-(--gl-button-danger-primary-foreground-color-default) hover:bg-(--gl-button-danger-primary-background-color-hover) disabled:gl-opacity-5"
            :disabled="takingDown"
            @click="takeDown(held.year)"
          >
            Yes
          </button>
          <button
            type="button"
            class="gl-rounded-md gl-px-3 gl-py-2 gl-font-semibold gl-text-subtle hover:gl-text-strong"
            :disabled="takingDown"
            @click="confirming = undefined"
          >
            No
          </button>
        </span>
        <button
          v-else
          type="button"
          class="gl-ml-auto gl-rounded-md gl-p-2 gl-text-subtle hover:bg-(--gl-action-neutral-background-color-hover) hover:gl-text-danger"
          :aria-label="`Delete my ${held.year}`"
          :title="`Delete my ${held.year}`"
          @click="confirming = held.year"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            class="gl-h-5 gl-w-5"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
          </svg>
        </button>
      </li>
    </ul>
    <p v-if="failure" class="gl-mt-3 gl-text-sm gl-leading-16 gl-text-danger">{{ failure }}</p>
  </details>
</template>
