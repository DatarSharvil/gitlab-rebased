<script setup lang="ts">
import { computed, ref } from 'vue';
import RebasedAvatar from '../../components/rebased/RebasedAvatar.vue';
import RebasedBadge from '../../components/rebased/RebasedBadge.vue';
import RebasedButton from '../../components/rebased/RebasedButton.vue';

const { people, ranked, picked } = defineProps<{
  people: { username: string; count: number }[];
  ranked: number;
  picked: string | null;
}>();

defineEmits<{ pick: [username: string] }>();

const showingEveryone = ref(false);
const chips = computed(() => (showingEveryone.value ? people : people.slice(0, ranked)));
</script>

<template>
  <ul class="gl-mt-3 gl-flex gl-flex-wrap gl-gap-2">
    <li v-for="person in chips" :key="person.username">
      <button
        type="button"
        class="gl-flex gl-items-center gl-gap-2 gl-rounded-full gl-border-1 gl-bg-subtle gl-py-1 gl-pl-1 gl-pr-3 hover:bg-(--gl-action-neutral-background-color-hover) focus-visible:gl-focus gl-transition-colors"
        :class="picked === person.username ? 'gl-border-strong' : 'gl-border-subtle'"
        :aria-pressed="picked === person.username"
        @click="$emit('pick', person.username)"
      >
        <RebasedAvatar :entity-name="person.username" :size="24" />
        <span class="gl-text-sm gl-font-semibold gl-text-default">{{ person.username }}</span>
        <RebasedBadge>{{ person.count }}</RebasedBadge>
      </button>
    </li>
    <li v-if="!showingEveryone && people.length > ranked">
      <RebasedButton size="small" category="tertiary" @click="showingEveryone = true">
        + {{ people.length - ranked }} more
      </RebasedButton>
    </li>
  </ul>
</template>
