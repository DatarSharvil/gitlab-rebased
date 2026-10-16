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
  <div v-if="!asking" ref="menu" class="gl-relative">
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
          <div class="gl-flex gl-items-start gl-gap-4">
            <RebasedAvatar :entity-name="viewer.username" :src="viewer.avatarUrl" :size="48" />
            <div class="gl-flex-1 gl-min-w-0">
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
              <p v-else class="gl-text-base gl-leading-20 gl-text-subtle gl-truncate">@{{ viewer.username }}</p>
            </div>
          </div>
        </div>

        <div class="gl-p-3">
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
            class="gl-w-full gl-flex gl-items-center gl-gap-4 gl-px-4 gl-py-3 gl-text-base gl-leading-20 gl-text-default hover:bg-(--gl-action-neutral-background-color-hover) gl-rounded-lg gl-transition-colors"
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
      class="gl-rounded-lg bg-(--gl-button-confirm-primary-background-color-default) gl-px-4 gl-py-3 gl-text-base gl-leading-20 gl-font-bold text-(--gl-button-confirm-primary-foreground-color-default) hover:bg-(--gl-button-confirm-primary-background-color-hover)"
      @click="signIn"
    >
      Sign in with GitLab
    </button>
  </div>
</template>
