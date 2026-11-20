<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { measure } from '~/web/components/measure';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import type { Application } from '../authorising/authorisation';
import SignedInAs from '../authorising/SignedInAs.vue';
import { useViewer } from '../authorising/useViewer';
import { type YearHeld, yourYears } from '../serving/yourYears';
import { type Gathering, REST, showsARun } from '../surface/runShown';
import StorySurface from '../surface/StorySurface.vue';
import { contributingLine } from './contributing';
import GatherAYear from './GatherAYear.vue';
import YearsYouHold from './YearsYouHold.vue';

interface Props {
  application?: Application;
  offersAGather?: boolean;
}

const props = defineProps<Props>();

const { viewer, asking, failure, signIn, signOut } = useViewer(() => props.application);

const startSignIn = (): void => {
  measure('sign_in_start', { method: 'gitlab' });
  void signIn();
};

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

const asked = ref<number>();
const gathering = ref<Gathering>(REST);
const loading = computed(() => showsARun(gathering.value));

const follow = (year: number, now: Gathering): void => {
  asked.value = year;
  gathering.value = now;
};

const contributing = computed(() =>
  contributingLine(props.application?.instanceUrl, viewer.value !== undefined, Date.now()),
);

const followContributing = (): void => {
  if (contributing.value)
    measure('contribute_open', { placement: 'home', content_type: contributing.value.contentType });
};

const LEDE = 'view-lede max-w-[30ch] text-(--mute)';
</script>

<template>
  <StorySurface :gathering="viewer ? gathering : REST" :year="asked" :handle="viewer?.username">
    <p v-if="!application" :class="LEDE">
      No sign-in here. A report is served at <code>/&lt;username&gt;/&lt;year&gt;</code>.
    </p>

    <p v-else-if="asking" :class="LEDE">One moment…</p>

    <template v-else-if="viewer">
      <p v-if="years === undefined" :class="LEDE">Looking for your Rebased…</p>
      <template v-else>
        <p v-if="years.length === 0 && !loading" :class="LEDE">
          There is no Rebased here for <strong>@{{ viewer.username }}</strong> yet.
        </p>
        <GatherAYear
          :joined-at="viewer.joinedAt"
          :years="years"
          :offers-a-gather="offersAGather"
          @stored="stored"
          @gathering="follow"
        />
        <div v-if="years.length > 0 && !loading" class="gl-max-w-62">
          <YearsYouHold :years="years" @taken-down="takenDown" />
        </div>
      </template>

      <SignedInAs v-if="!loading" :viewer="viewer" class="gl-mt-6">
        <RebasedButton category="tertiary" @click="signOut">Sign out</RebasedButton>
      </SignedInAs>
    </template>

    <div v-else class="gl-mt-7 gl-flex gl-flex-wrap gl-items-center gl-gap-5">
      <RebasedButton variant="confirm" @click="startSignIn">Sign in with GitLab</RebasedButton>
      <span class="gl-font-monospace gl-text-sm text-(--mute)">read-only, nothing is posted</span>
    </div>

    <p v-if="contributing && !asking && !loading" class="gl-mt-6 gl-text-sm gl-leading-20 text-(--mute)">
      {{ contributing.lead }}
      <a
        :href="contributing.href"
        target="_blank"
        rel="noopener noreferrer"
        class="gl-font-bold gl-text-link"
        @click="followContributing"
        >{{
          contributing.link
        }}</a
      >
    </p>

    <p v-if="failure" class="gl-mt-5 gl-text-sm gl-leading-16 gl-text-danger">{{ failure }}</p>
  </StorySurface>
</template>
