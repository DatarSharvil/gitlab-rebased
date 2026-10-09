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
  <details class="group mt-5">
    <summary
      class="inline-flex cursor-pointer list-none items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
    >
      My years ({{ years.length }})
      <span aria-hidden="true" class="transition-transform group-open:rotate-180">▾</span>
    </summary>
    <ul
      class="mt-2 divide-y divide-neutral-200 rounded-lg border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800"
    >
      <li v-for="held of years" :key="held.year" class="flex items-center gap-3 px-4 py-2 text-sm">
        <a :href="held.at" class="font-semibold text-orange-600 hover:text-orange-700">Open my {{ held.year }}</a>
        <span v-if="confirming === held.year" class="ml-auto flex items-center gap-2">
          <span class="text-neutral-600 dark:text-neutral-300">Delete {{ held.year }}?</span>
          <button
            type="button"
            class="rounded-md bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            :disabled="takingDown"
            @click="takeDown(held.year)"
          >
            Yes
          </button>
          <button
            type="button"
            class="rounded-md px-2.5 py-1 font-medium text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white"
            :disabled="takingDown"
            @click="confirming = undefined"
          >
            No
          </button>
        </span>
        <button
          v-else
          type="button"
          class="ml-auto rounded-md p-1 text-neutral-500 hover:bg-neutral-100 hover:text-red-600 dark:text-neutral-400 dark:hover:bg-neutral-900"
          :aria-label="`Delete my ${held.year}`"
          :title="`Delete my ${held.year}`"
          @click="confirming = held.year"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            class="h-4 w-4"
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
    <p v-if="failure" class="mt-2 text-xs text-red-600 dark:text-red-400">{{ failure }}</p>
  </details>
</template>
