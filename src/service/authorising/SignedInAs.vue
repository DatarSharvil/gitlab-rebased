<script setup lang="ts">
import RebasedAvatar from '~/web/components/rebased/RebasedAvatar.vue';
import type { Viewer } from './authorisation';

interface Props {
  viewer: Viewer;
}

defineProps<Props>();
</script>

<template>
  <div class="flex items-center gap-3">
    <RebasedAvatar :entity-name="viewer.username" :src="viewer.avatarUrl" :size="48" />
    <div class="min-w-0">
      <p class="truncate text-sm font-semibold text-neutral-900 dark:text-white">{{ viewer.name }}</p>
      <p class="truncate text-sm text-neutral-500 dark:text-neutral-400">@{{ viewer.username }}</p>
    </div>
  </div>
</template>
