<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import type { Application } from '../authorising/authorisation';
import SignedInAs from '../authorising/SignedInAs.vue';
import { useViewer } from '../authorising/useViewer';
import { type YearHeld, yourYears } from '../serving/yourYears';
import StorySurface from '../surface/StorySurface.vue';
import { dims, type Gathering, REST } from '../surface/storyLights';
import type { Treatment } from '../surface/treatment';
import GatherAYear from './GatherAYear.vue';
import YearsYouHold from './YearsYouHold.vue';

interface Props {
  application?: Application;
  offersAGather?: boolean;
  treatment?: Treatment;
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

const asked = ref<number>();
const gathering = ref<Gathering>(REST);
const inFlight = computed(() => gathering.value.kind === 'queued' || gathering.value.kind === 'sets');

const follow = (year: number, now: Gathering): void => {
  asked.value = year;
  gathering.value = now;
};

const TODAY_LEDE = 'gl-mt-6 max-w-[36ch] leading-[1.4] text-[clamp(18px,1.8vw,24px)]';

const isNew = computed(() => props.treatment === 'new');

const LEDE = computed(() => (isNew.value ? 'rb-sb' : TODAY_LEDE));

const WAITING = computed(() => (isNew.value ? 'rb-sb rb-waiting' : TODAY_LEDE));
</script>

<template>
  <StorySurface :gathering="viewer ? gathering : REST" :year="asked" :treatment="treatment">
    <p v-if="!application" :class="LEDE">
      No sign-in here. A report is served at <code>/&lt;username&gt;/&lt;year&gt;</code>.
    </p>

    <p v-else-if="asking" :class="WAITING">One moment…</p>

    <template v-else-if="viewer">
      <p v-if="years === undefined" :class="WAITING">Looking for your Rebased…</p>
      <template v-else>
        <p v-if="years.length === 0 && !dims(gathering)" :class="LEDE">
          There is no Rebased here for <strong>@{{ viewer.username }}</strong> yet.
        </p>
        <GatherAYear
          :joined-at="viewer.joinedAt"
          :years="years"
          :offers-a-gather="offersAGather"
          :treatment="treatment"
          @stored="stored"
          @gathering="follow"
        />
        <div v-if="years.length > 0 && !inFlight" :class="isNew ? 'rb-pass' : 'gl-max-w-62'">
          <YearsYouHold :years="years" :treatment="treatment" @taken-down="takenDown" />
        </div>
      </template>

      <SignedInAs v-if="!inFlight" :viewer="viewer" :class="isNew ? 'rb-viewer' : 'gl-mt-6'">
        <RebasedButton category="tertiary" @click="signOut">Sign out</RebasedButton>
      </SignedInAs>
    </template>

    <div v-else-if="isNew" class="rb-actions">
      <RebasedButton variant="confirm" @click="signIn">Sign in with GitLab</RebasedButton>
      <span class="rb-note">read-only, nothing is posted</span>
    </div>
    <div v-else class="gl-mt-7 gl-flex gl-flex-wrap gl-items-center gl-gap-5">
      <RebasedButton variant="confirm" @click="signIn">Sign in with GitLab</RebasedButton>
      <span class="gl-font-monospace gl-text-sm text-(--mute)">read-only, nothing is posted</span>
    </div>

    <p v-if="failure" :class="[isNew ? 'rb-failure' : 'gl-mt-5 gl-text-sm gl-leading-16', 'gl-text-danger']">
      {{ failure }}
    </p>
  </StorySurface>
</template>
