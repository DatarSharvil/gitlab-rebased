<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import RebasedAvatar from '~/web/components/rebased/RebasedAvatar.vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import RebasedIcon from '~/web/components/rebased/RebasedIcon.vue';
import { invitationFor, invite } from '~/web/index/invitation';
import type { Application } from '../authorising/authorisation';
import { useViewer } from '../authorising/useViewer';
import { useBoardConnection } from '../serving/bugRunBoard';

interface Props {
  application: Application;
  subject?: string;
}

const props = defineProps<Props>();

const PANEL = {
  triggerName: 'gl-text-base gl-leading-20 gl-font-semibold gl-hidden sm:gl-block gl-max-w-15 gl-truncate',
  chevron: 'gl-hidden sm:gl-block gl-text-subtle',
  panel:
    'gl-absolute gl-right-0 gl-top-full gl-mt-3 gl-w-37 gl-max-w-[calc(100vw-2rem)] gl-bg-dropdown gl-rounded-xl gl-shadow-lg gl-border-1 gl-border-dropdown gl-overflow-hidden gl-z-4 gl-transition-all gl-duration-medium',
  header: 'gl-p-5 gl-border-b-1 gl-border-dropdown',
  headerName: 'gl-text-base gl-leading-20 gl-font-bold gl-text-strong gl-truncate',
  headerHandle: 'gl-text-base gl-leading-20 gl-text-link gl-transition-colors',
  item: 'gl-flex gl-items-center gl-gap-4 gl-px-4 gl-py-3 gl-text-base gl-leading-20 gl-text-default hover:bg-(--gl-action-neutral-background-color-hover) gl-rounded-lg gl-transition-colors',
  itemIcon: 'gl-text-subtle',
  itemHint: 'gl-ml-auto gl-text-subtle',
} as const;

const { viewer, asking, signIn, signOut } = useViewer(() => props.application);

useBoardConnection(() => viewer.value !== undefined);

watch([asking, viewer], ([stillAsking, signedIn]) => {
  if (!stillAsking && props.subject !== undefined) invite(invitationFor(props.subject, signedIn));
});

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
  document.addEventListener('astro:before-swap', () => invite(undefined), { once: true });
});

onBeforeUnmount(() => {
  document.removeEventListener('click', closeUnlessWithin);
  document.removeEventListener('keydown', closeOnEscape);
});
</script>

<template>
  <div v-if="!asking" ref="menu" class="gl-relative gl-ml-auto">
    <template v-if="viewer">
      <RebasedButton
        category="tertiary"
        :aria-expanded="open"
        aria-haspopup="true"
        :aria-label="`Signed in as @${viewer.username}`"
        @click="open = !open"
      >
        <RebasedAvatar :entity-name="viewer.username" :src="viewer.avatarUrl" :size="32" />
        <span :class="PANEL.triggerName">{{ viewer.name }}</span>
        <RebasedIcon name="chevron-down" :class="PANEL.chevron" />
      </RebasedButton>

      <div v-if="open" :class="PANEL.panel">
        <div :class="PANEL.header">
          <div class="gl-flex gl-items-start gl-gap-4">
            <RebasedAvatar :entity-name="viewer.username" :src="viewer.avatarUrl" :size="48" />
            <div class="gl-flex-1 gl-min-w-0">
              <p :class="PANEL.headerName">{{ viewer.name }}</p>
              <a
                v-if="viewer.webUrl"
                :href="viewer.webUrl"
                target="_blank"
                rel="noopener noreferrer"
                :class="PANEL.headerHandle"
              >
                @{{ viewer.username }}
              </a>
              <p v-else class="gl-text-base gl-leading-20 gl-text-subtle gl-truncate">@{{ viewer.username }}</p>
            </div>
          </div>
        </div>

        <div class="gl-p-3">
          <a v-if="viewer.webUrl" :href="viewer.webUrl" target="_blank" rel="noopener noreferrer" :class="PANEL.item">
            <RebasedIcon name="user" :class="PANEL.itemIcon" />
            View GitLab Profile
            <RebasedIcon name="external-link" :size="12" :class="PANEL.itemHint" />
          </a>
          <button type="button" :class="[PANEL.item, 'gl-w-full']" @click="signOut">
            <RebasedIcon name="leave" :class="PANEL.itemIcon" />
            Sign out
          </button>
        </div>
      </div>
    </template>
    <RebasedButton v-else variant="confirm" @click="signIn">Sign in with GitLab</RebasedButton>
  </div>
</template>
