<script setup lang="ts">
import { ref, watch } from 'vue';
import RebasedAvatar from '~/web/components/rebased/RebasedAvatar.vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import type { Application } from '../authorising/authorisation';
import { useViewer } from '../authorising/useViewer';
import { type YearHeld, yourYears } from '../serving/yourYears';
import GatherAYear from './GatherAYear.vue';
import StorySurface from './StorySurface.vue';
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

const LEDE = 'gl-mt-6 max-w-[36ch] leading-[1.4] text-[clamp(18px,1.8vw,24px)]';
</script>

<template>
  <StorySurface>
    <p v-if="!application" :class="LEDE">
      No sign-in here. A report is served at <code>/&lt;username&gt;/&lt;year&gt;</code>.
    </p>

    <p v-else-if="asking" :class="LEDE">One moment…</p>

    <template v-else-if="viewer">
      <p v-if="years === undefined" :class="LEDE">Looking for your Rebased…</p>
      <template v-else>
        <p v-if="years.length === 0" :class="LEDE">
          There is no Rebased here for <strong>@{{ viewer.username }}</strong> yet.
        </p>
        <GatherAYear :joined-at="viewer.joinedAt" :years="years" :offers-a-gather="offersAGather" @stored="stored" />
        <div v-if="years.length > 0" class="gl-max-w-62">
          <YearsYouHold :years="years" @taken-down="takenDown" />
        </div>
      </template>

      <div class="gl-mt-6 gl-flex gl-flex-wrap gl-items-center gl-gap-4">
        <RebasedAvatar :entity-name="viewer.username" :src="viewer.avatarUrl" :size="32" />
        <span class="gl-font-monospace gl-text-sm text-(--mute)">signed in as @{{ viewer.username }}</span>
        <RebasedButton category="tertiary" @click="signOut">Sign out</RebasedButton>
      </div>
    </template>

    <div v-else class="gl-mt-7 gl-flex gl-flex-wrap gl-items-center gl-gap-5">
      <RebasedButton variant="confirm" @click="signIn">Sign in with GitLab</RebasedButton>
      <span class="gl-font-monospace gl-text-sm text-(--mute)">read-only, nothing is posted</span>
    </div>

    <p v-if="failure" class="gl-mt-5 gl-text-sm gl-leading-16 gl-text-danger">{{ failure }}</p>
  </StorySurface>
</template>
