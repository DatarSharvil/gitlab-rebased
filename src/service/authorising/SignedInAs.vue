<script setup lang="ts">
import RebasedAvatar from '~/web/components/rebased/RebasedAvatar.vue';
import type { Viewer } from './authorisation';

interface Props {
  viewer: Viewer;
}

defineProps<Props>();
</script>

<template>
  <div class="gl-flex gl-flex-wrap gl-items-center gl-gap-4">
    <RebasedAvatar :entity-name="viewer.username" :src="viewer.avatarUrl" :size="32" />
    <span class="gl-min-w-0 gl-font-monospace gl-text-sm gl-wrap-anywhere text-(--mute)">
      signed in as @{{ viewer.username }}
    </span>
    <slot />
  </div>
</template>
