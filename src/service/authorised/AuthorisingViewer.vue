<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { HOME_PAGE } from '~/web/index/invitation';
import { type Application, aPathHere, completeAuthorisation, failureIn } from '../authorising/authorisation';
import { tab } from '../authorising/browser';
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
    const { returnTo, signInGrant } = await completeAuthorisation(props.application, returned, tab());
    await openSession(signInGrant);
    const onward = returnTo === HOME_PAGE ? ((await yourYears())[0]?.at ?? returnTo) : returnTo;

    // Replaced rather than assigned: the code in this address is spent, and Back onto it fails.
    location.replace(aPathHere(onward, location.origin));
  } catch (cause) {
    failure.value = failureIn(cause);
  }
});
</script>

<template>
  <p v-if="failure" class="gl-max-w-62 gl-font-monospace gl-font-[500] text-[13px] leading-[1.6] gl-text-warning">
    {{ failure }}
  </p>
  <p v-else class="gl-font-monospace gl-font-[500] text-[12px] leading-none tracking-[0.08em] gl-text-subtle">
    Signing you in…
  </p>
</template>
