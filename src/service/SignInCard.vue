<script setup lang="ts">
import { ref, watch } from 'vue';
import UserAvatar from '~/web/components/UserAvatar.vue';
import type { Application } from './authorisation';
import { theirReports } from './theirReports';
import { useViewer } from './useViewer';

interface Props {
  application?: Application;
}

const props = defineProps<Props>();

const { viewer, asking, failure, signIn, signOut } = useViewer(props.application);

/**
 * Which years this service holds a report of theirs. Signing in routes them straight to the newest,
 * so this is for a visit to this page by somebody already signed in.
 */
const years = ref<string[]>();

watch(viewer, async (signedIn) => {
  years.value = signedIn === undefined ? undefined : await theirReports(signedIn.username);
});
</script>

<template>
  <div
    class="w-full max-w-lg rounded-2xl border border-neutral-200 bg-white p-6 text-left shadow-xl dark:border-neutral-800 dark:bg-neutral-950"
  >
    <h1 class="text-xl font-semibold text-neutral-900 dark:text-white">GitLab Rebased</h1>

    <p v-if="!application" class="mt-4 text-sm text-neutral-600 dark:text-neutral-300">
      No sign-in here. A report is served at <code>/&lt;username&gt;/&lt;year&gt;</code>.
    </p>

    <div v-else-if="asking" class="mt-6 text-sm text-neutral-500 dark:text-neutral-400">One moment…</div>

    <div v-else-if="viewer" class="mt-6">
      <div class="flex items-center gap-3">
        <UserAvatar :username="viewer.username" :avatar-url="viewer.avatarUrl" :size="48" />
        <div class="min-w-0">
          <p class="truncate text-sm font-semibold text-neutral-900 dark:text-white">{{ viewer.name }}</p>
          <p class="truncate text-sm text-neutral-500 dark:text-neutral-400">@{{ viewer.username }}</p>
        </div>
      </div>

      <div v-if="years === undefined" class="mt-5 text-sm text-neutral-500 dark:text-neutral-400">
        Looking for your Rebased…
      </div>
      <div v-else-if="years.length > 0" class="mt-5 flex flex-wrap gap-2">
        <a
          v-for="year of years"
          :key="year"
          :href="`/${viewer.username}/${year}`"
          class="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
        >
          Open my {{ year }}
        </a>
      </div>
      <!-- Nothing has been gathered for them yet, which is #181 and #182 rather than a fault here. -->
      <p v-else class="mt-5 text-sm text-neutral-600 dark:text-neutral-300">
        There is no Rebased here for <strong>@{{ viewer.username }}</strong> yet.
      </p>

      <button
        type="button"
        class="mt-5 text-sm font-medium text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-200"
        @click="signOut"
      >
        Sign out
      </button>
    </div>

    <div v-else class="mt-6">
      <button
        type="button"
        class="rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
        @click="signIn"
      >
        Sign in with GitLab
      </button>
    </div>

    <p v-if="failure" class="mt-4 text-xs text-red-600 dark:text-red-400">{{ failure }}</p>
  </div>
</template>
