<!-- PROTOTYPE, not for main: SignInCard.vue with the bar swapped for SignInBar.prototype.vue. -->
<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue';
import { measure } from '~/web/components/measure';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import { pageSound } from '~/web/index/pageSound';
import type { Application } from '../authorising/authorisation';
import SignedInAs from '../authorising/SignedInAs.vue';
import { useViewer } from '../authorising/useViewer';
import { useBoardConnection } from '../serving/bugRunBoard';
import { type YearHeld, yourYears } from '../serving/yourYears';
import { GATE_SOUNDS } from '../surface/gateSound';
import { type Gathering, REST, showsARun } from '../surface/runShown';
import StorySurface from '../surface/StorySurface.vue';
import { contributingLine } from './contributing';
import GatherAYear from './GatherAYear.vue';
import SignInBar, { type Mark } from './SignInBar.prototype.vue';
import YearsYouHold from './YearsYouHold.vue';

interface Props {
  application?: Application;
  mark: Mark;
}

const props = defineProps<Props>();

const { viewer, asking, failure, signIn, signOut } = useViewer(() => props.application);

useBoardConnection(() => viewer.value !== undefined);

const startSignIn = (): void => {
  pageSound().play(GATE_SOUNDS.enter);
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
const leaving = ref(false);
const gatherAYear = useTemplateRef<InstanceType<typeof GatherAYear>>('gatherAYear');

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

const phase = computed(() => {
  if (!props.application) return 'no-sign-in';
  if (asking.value) return 'asking';
  return viewer.value ? 'signed-in' : 'signed-out';
});

const LEDE = 'view-lede max-w-[30ch] text-(--mute)';
</script>

<template>
  <StorySurface
    :gathering="viewer ? gathering : REST"
    :year="asked"
    :handle="viewer?.username"
    :greeting="phase === 'signed-out' ? 'Hello, builder.' : undefined"
    :leaving="leaving"
    @start-run="gatherAYear?.start()"
  >
    <p v-if="phase === 'no-sign-in'" :class="LEDE">
      No sign-in here. A report is served at <code>/&lt;username&gt;/&lt;year&gt;</code>.
    </p>

    <p v-else-if="phase === 'asking'" :class="LEDE">One moment…</p>

    <template v-else-if="phase === 'signed-out'">
      <p class="gdesc">
        Rebased turns your year on GitLab into a game you can play. Every level is built from your own work.
      </p>
      <ul class="gchips" aria-label="What Rebased reads">
        <li>Merge requests</li>
        <li>Reviews</li>
        <li>Contributions</li>
      </ul>
      <p class="gtrust">read-only, nothing is posted</p>
    </template>

    <template v-else-if="viewer">
      <p v-if="years === undefined" :class="LEDE">Looking for your Rebased…</p>
      <template v-else>
        <p v-if="years.length === 0 && !loading" :class="LEDE">
          There is no Rebased here for <strong>@{{ viewer.username }}</strong> yet.
        </p>
        <GatherAYear
          ref="gatherAYear"
          v-model:leaving="leaving"
          :joined-at="viewer.joinedAt"
          :years="years"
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

    <p v-if="contributing && !asking && !loading" class="gl-mt-6 gl-text-sm gl-leading-20 text-(--mute)">
      {{ contributing.lead }}
      <RebasedButton
        category="tertiary"
        :href="contributing.href"
        target="_blank"
        rel="noopener noreferrer"
        @click="followContributing"
        >{{
          contributing.link
        }}</RebasedButton
      >
    </p>

    <p v-if="failure" class="gl-mt-5 gl-text-sm gl-leading-16 gl-text-danger">{{ failure }}</p>

    <template v-if="phase === 'signed-out'" #bar>
      <SignInBar :mark="mark" @click="startSignIn">Sign in with GitLab</SignInBar>
    </template>
  </StorySurface>
</template>

<style scoped>
.gdesc {
  max-width: 40ch;
  margin: 0 auto 18px;
  font: 400 13px / 1.5 var(--f-sans);
  color: var(--fg2);
}
.gchips {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.gchips li {
  padding: 4px 12px;
  border-radius: 8px;
  background: #18171d;
  font: 400 12px / 20px var(--f-sans);
  color: var(--fg);
}
.gtrust {
  margin: 16px 0 0;
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.04em;
  color: var(--fg2);
}
</style>
