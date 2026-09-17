<script setup lang="ts">
import { watch } from 'vue';
import UserAvatar from '~/web/components/UserAvatar.vue';
import type { Application } from '../authorising/authorisation';
import { useViewer } from '../authorising/useViewer';

interface Props {
  /** The application the deployment registered. A page renders this island only where there is one. */
  application: Application;
}

const props = defineProps<Props>();

// What signing in asks for is said on the landing page, which is where somebody decides to. This
// is the same state on a page they are already reading, so it is the button and nothing else.
const { viewer, asking, signIn, signOut } = useViewer(props.application);

// Which projection of the report this page is was decided by the server off the cookie, so a
// viewer who stops being one is still reading the page they were. Whichever way they stopped —
// the button, or the authorisation running out under them — the page is fetched again as whoever
// they now are. Signing in needs none of this: it arrives back here as a navigation.
watch(viewer, (now, before) => {
  if (before !== undefined && now === undefined) location.reload();
});
</script>

<template>
  <div v-if="!asking" class="flex items-center gap-2">
    <template v-if="viewer">
      <UserAvatar :username="viewer.username" :avatar-url="viewer.avatarUrl" :size="32" />
      <span class="max-w-[10rem] truncate text-sm text-neutral-700 dark:text-neutral-300" :title="viewer.name">
        @{{ viewer.username }}
      </span>
      <button
        type="button"
        class="rounded-lg bg-white/80 px-2 py-1 text-sm font-medium text-neutral-600 backdrop-blur hover:bg-white dark:bg-neutral-950/80 dark:text-neutral-300 dark:hover:bg-neutral-950"
        @click="signOut"
      >
        Sign out
      </button>
    </template>
    <button
      v-else
      type="button"
      class="rounded-lg bg-orange-600 px-3 py-2 text-sm font-semibold text-white hover:bg-orange-700"
      @click="signIn"
    >
      Sign in with GitLab
    </button>
  </div>
</template>
