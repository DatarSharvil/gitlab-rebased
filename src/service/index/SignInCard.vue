<script setup lang="ts">
import { ref, watch } from 'vue';
import type { Application } from '../authorising/authorisation';
import SignedInAs from '../authorising/SignedInAs.vue';
import { useViewer } from '../authorising/useViewer';
import { type YearHeld, yourYears } from '../serving/yourYears';
import GatherAYear from './GatherAYear.vue';
import YearsYouHold from './YearsYouHold.vue';

interface Props {
  application?: Application;
  offersAGather?: boolean;
}

const props = defineProps<Props>();

const { viewer, asking, failure, signIn, signOut } = useViewer(() => props.application);

const years = ref<YearHeld[]>();

watch(viewer, async (signedIn) => {
  years.value = signedIn === undefined ? undefined : await yourYears();
});

const stored = async (): Promise<void> => {
  years.value = await yourYears();
};

const takenDown = (taken: string): void => {
  years.value = years.value?.filter((held) => held.year !== taken);
};
</script>

<template>
  <div
    class="gl-w-full gl-max-w-62 gl-rounded-2xl gl-border-1 gl-border-default gl-bg-default gl-p-6 gl-text-left gl-shadow-lg"
  >
    <h1 class="gl-text-size-h2 gl-leading-28 gl-font-bold gl-text-strong">GitLab Rebased</h1>

    <p v-if="!application" class="gl-mt-5 gl-text-base gl-leading-20 gl-text-subtle">
      No sign-in here. A report is served at <code>/&lt;username&gt;/&lt;year&gt;</code>.
    </p>

    <div v-else-if="asking" class="gl-mt-6 gl-text-base gl-leading-20 gl-text-subtle">One moment…</div>

    <div v-else-if="viewer" class="gl-mt-6">
      <SignedInAs :viewer="viewer" />

      <div v-if="years === undefined" class="gl-mt-5 gl-text-base gl-leading-20 gl-text-subtle">
        Looking for your Rebased…
      </div>
      <template v-else>
        <YearsYouHold v-if="years.length > 0" :years="years" @taken-down="takenDown" />
        <div v-else class="gl-mt-5 gl-text-base gl-leading-20 gl-text-subtle">
          There is no Rebased here for <strong>@{{ viewer.username }}</strong> yet.
        </div>

        <GatherAYear :joined-at="viewer.joinedAt" :years="years" :offers-a-gather="offersAGather" @stored="stored" />
      </template>

      <button
        type="button"
        class="gl-mt-5 gl-text-base gl-leading-20 gl-font-semibold gl-text-subtle hover:gl-text-default"
        @click="signOut"
      >
        Sign out
      </button>
    </div>

    <div v-else class="gl-mt-6">
      <button
        type="button"
        class="gl-rounded-lg bg-(--gl-button-confirm-primary-background-color-default) gl-px-5 gl-py-3 gl-text-base gl-leading-20 gl-font-bold text-(--gl-button-confirm-primary-foreground-color-default) hover:bg-(--gl-button-confirm-primary-background-color-hover)"
        @click="signIn"
      >
        Sign in with GitLab
      </button>
    </div>

    <p v-if="failure" class="gl-mt-5 gl-text-sm gl-leading-16 gl-text-danger">{{ failure }}</p>
  </div>
</template>
