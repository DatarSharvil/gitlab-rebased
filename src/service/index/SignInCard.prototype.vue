<script setup lang="ts">
// PROTOTYPE, throwaway: SignInCard.vue's behaviour on the cover's ground. Same states, same copy,
// same Rebased components; only the surface around them changes.
import { computed, ref, watch } from 'vue';
import RebasedAvatar from '~/web/components/rebased/RebasedAvatar.vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import type { Application } from '../authorising/authorisation';
import { useViewer } from '../authorising/useViewer';
import { type YearHeld, yourYears } from '../serving/yourYears';
import GatherAYear from './GatherAYear.prototype.vue';
import StorySurface from './StorySurface.prototype.vue';
import { type Gathering, REST } from './storyLights.prototype';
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

const year = ref(new Date().getUTCFullYear());
const gathering = ref<Gathering>(REST);
const speaks = computed(() => ['queued', 'sets', 'whole'].includes(gathering.value.kind));

const follow = (asked: number, now: Gathering): void => {
  year.value = asked;
  gathering.value = now;
};

const LARGE = 'min-h-[44px]! px-[22px]! text-[15px]! font-[600]!';
const LEDE = 'gl-mt-6 max-w-[36ch] leading-[1.4] text-[clamp(18px,1.8vw,24px)]';
</script>

<template>
  <StorySurface :year="year" :gathering="viewer ? gathering : REST" invented>
    <p v-if="!application" :class="LEDE">
      No sign-in here. A report is served at <code>/&lt;username&gt;/&lt;year&gt;</code>.
    </p>

    <p v-else-if="asking" :class="LEDE">One moment…</p>

    <template v-else-if="viewer">
      <p v-if="years === undefined" :class="LEDE">Looking for your Rebased…</p>
      <template v-else>
        <p v-if="years.length === 0 && !speaks" :class="LEDE">
          There is no Rebased here for <strong>@{{ viewer.username }}</strong> yet.
        </p>

        <GatherAYear
          :joined-at="viewer.joinedAt"
          :years="years"
          :offers-a-gather="offersAGather"
          @stored="stored"
          @gathering="follow"
        />

        <div
          v-if="years.length > 0 && !speaks"
          class="gl-max-w-62 [&_ul]:bg-[rgba(19,18,25,.82)] [&_ul]:backdrop-blur-sm"
        >
          <YearsYouHold :years="years" @taken-down="takenDown" />
        </div>
      </template>

      <div v-if="!speaks" class="gl-mt-6 gl-flex gl-flex-wrap gl-items-center gl-gap-4">
        <RebasedAvatar :entity-name="viewer.username" :src="viewer.avatarUrl" :size="32" />
        <span class="gl-font-monospace text-[12px] text-(--mute)">signed in as @{{ viewer.username }}</span>
        <RebasedButton category="tertiary" size="small" @click="signOut">Sign out</RebasedButton>
      </div>
    </template>

    <div v-else class="gl-mt-7 gl-flex gl-flex-wrap gl-items-center gl-gap-5">
      <RebasedButton variant="confirm" :class="LARGE" @click="signIn">Sign in with GitLab</RebasedButton>
      <span class="gl-font-monospace text-[12px] text-(--mute)">read-only, nothing is posted</span>
    </div>

    <p v-if="failure" class="gl-mt-5 gl-text-sm gl-leading-16 gl-text-danger">{{ failure }}</p>
  </StorySurface>
</template>
