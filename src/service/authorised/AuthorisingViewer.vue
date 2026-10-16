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
import { yourYears } from '../serving/yourYears';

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
      viewer !== undefined && returnTo === LANDING_PATH ? ((await yourYears())[0]?.at ?? returnTo) : returnTo;

    // Replaced rather than assigned: the code in this address is spent, and Back onto it fails.
    location.replace(aPathHere(onward, location.origin));
  } catch (cause) {
    failure.value = failureIn(cause);
  }
});
</script>

<template>
  <p v-if="failure" class="gl-max-w-62 gl-text-base gl-leading-20 gl-text-warning">{{ failure }}</p>
  <p v-else class="gl-text-base gl-leading-20 gl-text-subtle">Signing you in…</p>
</template>
