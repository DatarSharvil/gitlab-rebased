<script setup lang="ts">
import { onMounted, ref } from 'vue';
import {
  type Application,
  aPathHere,
  completeAuthorisation,
  failureIn,
  LANDING_PATH,
} from '../authorising/authorisation';
import { browser } from '../authorising/browser';
import { openSession } from '../authorising/session';
import { theirLatestReport } from '../serving/theirReports';

interface Props {
  application: Application;
}

const props = defineProps<Props>();

const failure = ref<string>();

onMounted(async () => {
  try {
    const returned = new URL(location.href);
    const { returnTo, signInGrant } = await completeAuthorisation(props.application, returned, browser());
    const viewer = signInGrant === undefined ? undefined : (await openSession(signInGrant)).viewer;
    const onward =
      viewer !== undefined && returnTo === LANDING_PATH
        ? ((await theirLatestReport(viewer.username)) ?? returnTo)
        : returnTo;

    // Replaced rather than assigned: the code in this address is spent, and Back onto it fails.
    location.replace(aPathHere(onward, location.origin));
  } catch (cause) {
    failure.value = failureIn(cause);
  }
});
</script>

<template>
  <p v-if="failure" class="max-w-lg text-sm text-orange-700 dark:text-orange-400">{{ failure }}</p>
  <p v-else class="text-sm text-neutral-500 dark:text-neutral-400">Signing you in…</p>
</template>
