<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { DISCLOSURE_PANEL, disclosureItemClasses } from '~/web/components/rebased/disclosureDropdown';
import RebasedAvatar from '~/web/components/rebased/RebasedAvatar.vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import RebasedIcon from '~/web/components/rebased/RebasedIcon.vue';
import { HOME_PAGE, meet, readerOf } from '~/web/index/invitation';
import type { Application } from '../authorising/authorisation';
import { useViewer } from '../authorising/useViewer';
import { useBoardConnection } from '../serving/bugRunBoard';

interface Props {
  application: Application;
  subject?: string;
}

const props = defineProps<Props>();

const PANEL = {
  triggerName: 'gl-hidden sm:gl-block gl-max-w-15 gl-truncate',
  chevron: 'gl-hidden sm:gl-block',
  panel: `${DISCLOSURE_PANEL} gl-absolute gl-right-0 gl-top-full gl-mt-3 gl-w-37 gl-max-w-[calc(100vw-2rem)] gl-z-4`,
  header: 'gl-flex gl-items-start gl-gap-4 gl-px-4 gl-pt-3 gl-pb-4 gl-border-b-1 border-(--kit-line)',
  headerName: 'gl-text-base gl-leading-20 gl-font-semibold text-(--kit-fg) gl-truncate',
  headerHandle: 'gl-font-monospace gl-font-[500] text-[11px] tracking-[0.04em] text-(--kit-fg2) gl-truncate',
  items: 'gl-m-0 gl-py-2 gl-px-0 gl-list-none',
  itemHint: 'gl-ml-auto',
  foot: 'gl-flex gl-px-4 gl-pt-2 gl-pb-1 gl-border-t-1 border-(--kit-line)',
} as const;

const { viewer, asking, signIn, signOut } = useViewer(() => props.application);

useBoardConnection(() => viewer.value !== undefined);

watch([asking, viewer], ([stillAsking, signedIn]) => {
  if (stillAsking || props.subject === undefined) return;
  meet(readerOf(props.subject, signedIn));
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
  document.addEventListener('astro:before-swap', () => meet(undefined), { once: true });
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
        :aria-expanded="open"
        aria-haspopup="true"
        :aria-label="`Signed in as @${viewer.username}`"
        @click="open = !open"
      >
        <template #icon><RebasedAvatar :entity-name="viewer.username" :src="viewer.avatarUrl" :size="24" /></template>
        <span :class="PANEL.triggerName">{{ viewer.name }}</span>
        <RebasedIcon name="chevron-down" :size="12" :class="PANEL.chevron" />
      </RebasedButton>

      <div v-if="open" :class="PANEL.panel">
        <div :class="PANEL.header">
          <RebasedAvatar :entity-name="viewer.username" :src="viewer.avatarUrl" :size="48" />
          <div class="gl-flex-1 gl-min-w-0">
            <p :class="PANEL.headerName">{{ viewer.name }}</p>
            <p :class="PANEL.headerHandle">@{{ viewer.username }}</p>
          </div>
        </div>

        <ul :class="PANEL.items">
          <li>
            <a :href="HOME_PAGE" :class="disclosureItemClasses(false)">Your years</a>
          </li>
          <li v-if="viewer.webUrl">
            <a :href="viewer.webUrl" target="_blank" rel="noopener noreferrer" :class="disclosureItemClasses(false)">
              View GitLab Profile
              <RebasedIcon name="external-link" :size="12" :class="PANEL.itemHint" />
            </a>
          </li>
        </ul>

        <div :class="PANEL.foot">
          <RebasedButton category="tertiary" @click="signOut">Sign out</RebasedButton>
        </div>
      </div>
    </template>
    <RebasedButton v-else variant="confirm" icon="tanuki" class="gl-gap-3" @click="signIn"
      >Sign in with GitLab</RebasedButton
    >
  </div>
</template>
