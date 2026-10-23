<script setup lang="ts">
import { computed } from 'vue';
import type { StoryFigures } from '../storyFigures';
import FrameCopy from './FrameCopy.vue';
import { closestCollaborators, togetherFrameCopy } from './togetherFrame';

const { uniqueCollaborators, topCollaborators, progress } = defineProps<{
  uniqueCollaborators: StoryFigures['uniqueCollaborators'];
  topCollaborators: StoryFigures['topCollaborators'];
  progress: number;
}>();

const copy = computed(() => togetherFrameCopy({ uniqueCollaborators, topCollaborators }));
const closest = computed(() => closestCollaborators(topCollaborators));
</script>

<template>
  <FrameCopy :copy="copy" :progress="progress" side="left">
    <div v-if="closest" class="gl-sr-only">
      <p>{{ closest.intro }}</p>
      <ol>
        <li v-for="person in closest.people" :key="person">{{ person }}</li>
      </ol>
    </div>
  </FrameCopy>
</template>
