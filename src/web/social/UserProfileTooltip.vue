<script setup lang="ts">
import { computed } from 'vue';
import RebasedAvatar from '../components/rebased/RebasedAvatar.vue';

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

const formattedDate = computed(() => (props.createdAt ? new Date(props.createdAt).toLocaleDateString() : null));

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
    enter-active-class="gl-transition gl-duration-medium gl-ease"
    enter-from-class="gl-transform gl-scale-95 gl-opacity-0"
    enter-to-class="gl-transform gl-scale-100 gl-opacity-10"
    leave-active-class="gl-transition gl-duration-fast gl-ease"
    leave-from-class="gl-transform gl-scale-100 gl-opacity-10"
    leave-to-class="gl-transform gl-scale-95 gl-opacity-0"
  >
    <div
      v-if="show"
      class="gl-max-w-48 gl-bg-overlap gl-rounded-lg gl-shadow-lg gl-p-5 gl-text-base gl-leading-20"
      :style="tooltipStyle"
    >
      <div class="gl-space-y-4">
        <div class="gl-flex gl-items-start gl-gap-4">
          <RebasedAvatar :entity-name="username" :src="avatarUrl" :size="48" />
          <div class="gl-space-y-2 gl-min-w-0">
            <h3 class="gl-text-base gl-leading-20 gl-font-bold gl-text-strong gl-mb-0">@{{ username }}</h3>
            <div v-if="organization || jobTitle" class="gl-text-subtle">
              <span v-if="organization">{{ organization }}</span>
              <span v-if="organization && jobTitle"> • </span>
              <span v-if="jobTitle">{{ jobTitle }}</span>
            </div>
          </div>
        </div>

        <div v-if="bio" class="gl-text-subtle gl-whitespace-pre-line">{{ bio }}</div>

        <div class="gl-space-y-2 gl-text-subtle">
          <div v-if="groupCount">
            <span class="gl-font-semibold">{{ groupCount }}</span> GitLab groups
          </div>
          <div v-if="createdAt">Joined {{ formattedDate }}</div>
        </div>

        <div v-if="starredProjects?.length" class="gl-space-y-2">
          <h4 class="gl-heading-6 gl-mb-0">Projects you both starred</h4>
          <ul class="gl-space-y-2">
            <li v-for="project in starredProjects.slice(0, 3)" :key="project.fullPath">
              <a
                :href="`${instanceUrl}/${project.fullPath}`"
                target="_blank"
                rel="noopener noreferrer"
                class="gl-text-link hover:gl-underline"
              >
                {{ project.name }}
              </a>
            </li>
          </ul>
          <div v-if="starredProjects.length > 3" class="gl-text-subtle gl-text-sm gl-leading-16">
            +{{ starredProjects.length - 3 }} more
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>
