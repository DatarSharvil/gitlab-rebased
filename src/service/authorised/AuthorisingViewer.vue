<script setup lang="ts">
import { onMounted, ref } from 'vue';
import {
  type Application,
  completeAuthorisation,
  failureIn,
  LANDING_PATH,
  whoHolds,
} from '../authorising/authorisation';
import { browser } from '../authorising/browser';
import { theirLatestReport } from '../serving/theirReports';

interface Props {
  application: Application;
}

const props = defineProps<Props>();

const failure = ref<string>();

onMounted(async () => {
  try {
    const returned = new URL(location.href);
    const { returnTo, authorisation } = await completeAuthorisation(props.application, returned, browser());

    // Somebody who started on the landing page came to read their own year, not to arrive back at
    // the card they started from. Anywhere else they were already reading something, and that is
    // where they meant to stay.
    const onward =
      returnTo === LANDING_PATH
        ? ((await theirLatestReport((await whoHolds(props.application, authorisation)).username)) ?? returnTo)
        : returnTo;

    // Replaced rather than assigned: the code in this address is spent, and Back onto it fails.
    location.replace(onward);
  } catch (cause) {
    failure.value = failureIn(cause);
  }
});
</script>

<template>
  <p v-if="failure" class="max-w-lg text-sm text-orange-700 dark:text-orange-400">{{ failure }}</p>
  <p v-else class="text-sm text-neutral-500 dark:text-neutral-400">Signing you in…</p>
</template>
