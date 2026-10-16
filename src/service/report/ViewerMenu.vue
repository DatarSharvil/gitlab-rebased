<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { PROFILE_MENU } from '~/web/components/profileMenu';
import RebasedAvatar from '~/web/components/rebased/RebasedAvatar.vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import RebasedIcon from '~/web/components/rebased/RebasedIcon.vue';
import type { Application } from '../authorising/authorisation';
import { useViewer } from '../authorising/useViewer';

interface Props {
  application: Application;
}

const props = defineProps<Props>();

const { viewer, asking, signIn, signOut } = useViewer(() => props.application);

const menu = ref<HTMLElement | null>(null);
const open = ref(false);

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
      <RebasedButton
        category="tertiary"
        :aria-expanded="open"
        aria-haspopup="true"
        :aria-label="`Signed in as @${viewer.username}`"
        @click="open = !open"
      >
        <RebasedAvatar :entity-name="viewer.username" :src="viewer.avatarUrl" :size="32" />
        <span :class="PROFILE_MENU.triggerName">{{ viewer.name }}</span>
        <RebasedIcon name="chevron-down" :class="PROFILE_MENU.chevron" />
      </RebasedButton>

      <div v-if="open" :class="PROFILE_MENU.panel">
        <div :class="PROFILE_MENU.header">
          <div class="flex items-start gap-3">
            <RebasedAvatar :entity-name="viewer.username" :src="viewer.avatarUrl" :size="48" />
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
            <RebasedIcon name="user" :class="PROFILE_MENU.itemIcon" />
            View GitLab Profile
            <RebasedIcon name="external-link" :size="12" :class="PROFILE_MENU.itemHint" />
          </a>
          <button
            type="button"
            class="w-full flex items-center gap-3 px-3 py-2 text-sm text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors"
            @click="signOut"
          >
            <RebasedIcon name="leave" :class="PROFILE_MENU.itemIcon" />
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
