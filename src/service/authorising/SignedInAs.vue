<script setup lang="ts">
import RebasedAvatar from '~/web/components/RebasedAvatar/RebasedAvatar.vue';
import type { Viewer } from './authorisation';

interface Props {
  viewer: Viewer;
}

defineProps<Props>();
</script>

<template>
  <div class="gl-flex gl-items-center gl-gap-4">
    <RebasedAvatar :entity-name="viewer.username" :src="viewer.avatarUrl" :size="48" />
    <div class="gl-min-w-0">
      <p class="gl-truncate gl-text-base gl-leading-20 gl-font-bold gl-text-strong">{{ viewer.name }}</p>
      <p class="gl-truncate gl-text-base gl-leading-20 gl-text-subtle">@{{ viewer.username }}</p>
    </div>
  </div>
</template>
