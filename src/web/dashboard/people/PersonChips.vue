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
      <RebasedButton
        :selected="picked === person.username"
        :aria-pressed="picked === person.username"
        @click="$emit('pick', person.username)"
      >
        <template #icon><RebasedAvatar :entity-name="person.username" :size="24" /></template>
        {{ person.username }}
        <RebasedBadge>{{ person.count }}</RebasedBadge>
      </RebasedButton>
    </li>
    <li v-if="!showingEveryone && people.length > ranked">
      <RebasedButton size="small" category="tertiary" @click="showingEveryone = true">
        + {{ people.length - ranked }} more
      </RebasedButton>
    </li>
  </ul>
</template>
