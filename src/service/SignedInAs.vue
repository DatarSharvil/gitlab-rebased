<script setup lang="ts">
import UserAvatar from '~/web/components/UserAvatar.vue';
import type { Viewer } from './authorisation';

interface Props {
  /** Who the instance answered for the authorisation. A card renders this only where there is one. */
  viewer: Viewer;
}

defineProps<Props>();
</script>

<template>
  <div class="flex items-center gap-3">
    <UserAvatar :username="viewer.username" :avatar-url="viewer.avatarUrl" :size="48" />
    <div class="min-w-0">
      <p class="truncate text-sm font-semibold text-neutral-900 dark:text-white">{{ viewer.name }}</p>
      <p class="truncate text-sm text-neutral-500 dark:text-neutral-400">@{{ viewer.username }}</p>
    </div>
  </div>
</template>
