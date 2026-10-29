<script setup lang="ts">
import { ref } from 'vue';
import { buttonClasses } from '~/web/components/rebased/button';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import RebasedIcon from '~/web/components/rebased/RebasedIcon.vue';
import { failureIn } from '../authorising/authorisation';
import { takeDownYourYear, type YearHeld } from '../serving/yourYears';
import type { Treatment } from '../surface/treatment';

interface Props {
  years: readonly YearHeld[];
  treatment?: Treatment;
}

defineProps<Props>();

const emit = defineEmits<{ takenDown: [year: string] }>();

const SUMMARY = buttonClasses({
  variant: 'default',
  category: 'primary',
  size: 'medium',
  selected: false,
  iconOnly: false,
});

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
  <details :class="['group gl-mt-5', treatment === 'new' && 'rb-years']">
    <summary :class="[SUMMARY, 'gl-list-none']">
      My years ({{ years.length }})
      <RebasedIcon name="chevron-down" class="gl-transition-transform group-open:gl-rotate-180" />
    </summary>
    <ul
      class="gl-mt-3 gl-divide-y divide-(--gl-border-color-default) gl-rounded-lg gl-border-1 gl-border-default gl-bg-default"
    >
      <li
        v-for="held of years"
        :key="held.year"
        class="gl-flex gl-items-center gl-gap-4 gl-px-5 gl-py-3 gl-text-base gl-leading-20"
      >
        <a :href="held.at" class="gl-font-bold gl-text-link">Open my {{ held.year }}</a>
        <span v-if="confirming === held.year" class="gl-ml-auto gl-flex gl-items-center gl-gap-3">
          <span class="gl-text-subtle">Delete {{ held.year }}?</span>
          <RebasedButton variant="danger" size="small" :disabled="takingDown" @click="takeDown(held.year)">
            Yes
          </RebasedButton>
          <RebasedButton category="tertiary" size="small" :disabled="takingDown" @click="confirming = undefined">
            No
          </RebasedButton>
        </span>
        <RebasedButton
          v-else
          category="tertiary"
          icon="remove"
          class="gl-ml-auto"
          :aria-label="`Delete my ${held.year}`"
          :title="`Delete my ${held.year}`"
          @click="confirming = held.year"
        />
      </li>
    </ul>
    <p v-if="failure" class="gl-mt-3 gl-text-sm gl-leading-16 gl-text-danger">{{ failure }}</p>
  </details>
</template>
