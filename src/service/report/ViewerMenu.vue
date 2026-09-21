<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { PROFILE_ICON, PROFILE_MENU } from '~/web/components/profileMenu';
import UserAvatar from '~/web/components/UserAvatar.vue';
import type { Application } from '../authorising/authorisation';
import { useViewer } from '../authorising/useViewer';

interface Props {
  /** The application the deployment registered. A page renders this island only where there is one. */
  application: Application;
}

const props = defineProps<Props>();

const { viewer, asking, signIn, signOut } = useViewer(() => props.application);

const menu = ref<HTMLElement | null>(null);
const open = ref(false);

watch(viewer, (now, before) => {
  if (before !== undefined && now === undefined) location.reload();
});

const closeUnlessWithin = (event: MouseEvent) => {
  if (event.target instanceof Node && menu.value?.contains(event.target)) return;
  open.value = false;
};

const closeOnEscape = (event: KeyboardEvent) => {
  if (event.key === 'Escape') open.value = false;
};

onMounted(() => {
  document.addEventListener('click', closeUnlessWithin);
  document.addEventListener('keydown', closeOnEscape);
});

onBeforeUnmount(() => {
  document.removeEventListener('click', closeUnlessWithin);
  document.removeEventListener('keydown', closeOnEscape);
});
</script>

<template>
  <div v-if="!asking" ref="menu" class="relative">
    <template v-if="viewer">
      <button
        :class="PROFILE_MENU.trigger"
        type="button"
        :aria-expanded="open"
        aria-haspopup="true"
        :aria-label="`Signed in as @${viewer.username}`"
        @click="open = !open"
      >
        <UserAvatar :username="viewer.username" :avatar-url="viewer.avatarUrl" :size="32" />
        <span :class="PROFILE_MENU.triggerName">{{ viewer.name }}</span>
        <svg
          aria-hidden="true"
          :class="PROFILE_MENU.chevron"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          stroke-width="2"
        >
          <path stroke-linecap="round" stroke-linejoin="round" :d="PROFILE_ICON.chevron" />
        </svg>
      </button>

      <div v-if="open" :class="PROFILE_MENU.panel">
        <div :class="PROFILE_MENU.header">
          <div class="flex items-start gap-3">
            <UserAvatar :username="viewer.username" :avatar-url="viewer.avatarUrl" :size="48" />
            <div class="flex-1 min-w-0">
              <p :class="PROFILE_MENU.headerName">{{ viewer.name }}</p>
              <a
                v-if="viewer.webUrl"
                :href="viewer.webUrl"
                target="_blank"
                rel="noopener noreferrer"
                :class="PROFILE_MENU.headerHandle"
              >
                @{{ viewer.username }}
              </a>
              <p v-else class="text-sm text-neutral-500 dark:text-neutral-400 truncate">@{{ viewer.username }}</p>
            </div>
          </div>
        </div>

        <div class="p-2">
          <a
            v-if="viewer.webUrl"
            :href="viewer.webUrl"
            target="_blank"
            rel="noopener noreferrer"
            :class="PROFILE_MENU.item"
          >
            <svg
              aria-hidden="true"
              :class="PROFILE_MENU.itemIcon"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
            >
              <path stroke-linecap="round" stroke-linejoin="round" :d="PROFILE_ICON.person" />
            </svg>
            View GitLab Profile
            <svg
              aria-hidden="true"
              :class="PROFILE_MENU.itemHint"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
            >
              <path stroke-linecap="round" stroke-linejoin="round" :d="PROFILE_ICON.outward" />
            </svg>
          </a>
          <button
            type="button"
            class="w-full flex items-center gap-3 px-3 py-2 text-sm text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors"
            @click="signOut"
          >
            <svg
              aria-hidden="true"
              :class="PROFILE_MENU.itemIcon"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
            >
              <path stroke-linecap="round" stroke-linejoin="round" :d="PROFILE_ICON.leaving" />
            </svg>
            Sign out
          </button>
        </div>
      </div>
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
