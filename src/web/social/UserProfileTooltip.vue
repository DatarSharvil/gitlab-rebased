<script setup lang="ts">
import { computed } from 'vue';
import UserAvatar from '../components/UserAvatar.vue';

interface Props {
  username: string;
  instanceUrl: string;
  bio?: string | null;
  jobTitle?: string | null;
  organization?: string | null;
  createdAt?: string;
  groupCount?: number | null;
  avatarUrl?: string | null;
  starredProjects?: Array<{
    name: string;
    fullPath: string;
  }>;
  show: boolean;
  x?: number;
  y?: number;
}

const props = defineProps<Props>();

const formattedDate = props.createdAt ? new Date(props.createdAt).toLocaleDateString() : null;

const tooltipStyle = computed(() => {
  if (!props.x || !props.y) return {};
  return {
    position: 'fixed' as const,
    left: `${props.x}px`,
    top: `${props.y}px`,
    zIndex: 50,
    transform: 'translate(-50%, -100%)',
    marginTop: '-8px',
  };
});
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="transform scale-95 opacity-0"
    enter-to-class="transform scale-100 opacity-100"
    leave-active-class="transition duration-150 ease-in"
    leave-from-class="transform scale-100 opacity-100"
    leave-to-class="transform scale-95 opacity-0"
  >
    <div
      v-if="show"
      class="max-w-sm bg-white dark:bg-neutral-800 rounded-lg shadow-lg p-4 text-sm"
      :style="tooltipStyle"
    >
      <div class="space-y-3">
        <!-- Basic Info -->
        <div class="flex items-start gap-3">
          <UserAvatar :username="username" :avatar-url="avatarUrl" :size="48" />
          <div class="space-y-1 min-w-0">
            <h3 class="font-medium text-neutral-900 dark:text-white">@{{ username }}</h3>
            <div v-if="organization || jobTitle" class="text-neutral-600 dark:text-neutral-400">
              <span v-if="organization">{{ organization }}</span>
              <span v-if="organization && jobTitle"> • </span>
              <span v-if="jobTitle">{{ jobTitle }}</span>
            </div>
          </div>
        </div>

        <!-- Bio -->
        <div v-if="bio" class="text-neutral-600 dark:text-neutral-400 whitespace-pre-line">{{ bio }}</div>

        <!-- Additional Info -->
        <div class="space-y-1 text-neutral-600 dark:text-neutral-400">
          <div v-if="groupCount">
            <span class="font-medium">{{ groupCount }}</span> GitLab groups
          </div>
          <div v-if="createdAt">Joined {{ formattedDate }}</div>
        </div>

        <!-- The projects the two of you both starred, which is all this file holds of anybody's. -->
        <div v-if="starredProjects?.length" class="space-y-1">
          <h4 class="text-neutral-700 dark:text-neutral-300 font-medium">Projects you both starred</h4>
          <ul class="space-y-1">
            <li v-for="project in starredProjects.slice(0, 3)" :key="project.fullPath">
              <a
                :href="`${instanceUrl}/${project.fullPath}`"
                target="_blank"
                rel="noopener noreferrer"
                class="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 hover:underline"
              >
                {{ project.name }}
              </a>
            </li>
          </ul>
          <div v-if="starredProjects.length > 3" class="text-neutral-500 dark:text-neutral-400 text-xs">
            +{{ starredProjects.length - 3 }} more
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>
