<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue';
import {
  DISCLOSURE_PANEL,
  type DisclosureItem,
  type DisclosurePlacement,
  disclosureItemClasses,
} from './disclosureDropdown';
import RebasedButton from './RebasedButton.vue';
import RebasedIcon from './RebasedIcon.vue';

const {
  toggleText,
  items,
  placement = 'bottom-start',
  toggleClass = undefined,
} = defineProps<{
  toggleText: string;
  items: readonly DisclosureItem[];
  placement?: DisclosurePlacement;
  toggleClass?: string;
}>();

const PLACEMENTS: Record<DisclosurePlacement, string> = {
  'bottom-start': 'gl-absolute gl-left-0 gl-top-full gl-mt-3 gl-z-4',
  'bottom-end': 'gl-absolute gl-right-0 gl-top-full gl-mt-3 gl-z-4',
};

const id = useId();
const open = ref(false);
const root = useTemplateRef<HTMLElement>('root');

const links = () => [...(root.value?.querySelectorAll<HTMLElement>('li > a') ?? [])];

const toggleButton = () => root.value?.querySelector<HTMLElement>('[aria-controls]');

const focusAt = (index: number) => {
  const all = links();
  all[(index + all.length) % all.length]?.focus();
};

const show = async (focused?: number) => {
  open.value = true;
  if (focused === undefined) return;
  await nextTick();
  focusAt(focused);
};

const close = (refocus: boolean) => {
  open.value = false;
  if (refocus) toggleButton()?.focus();
};

const keyed = (event: KeyboardEvent) => {
  const at = links().indexOf(document.activeElement as HTMLElement);
  if (event.key === 'Escape' && open.value) {
    event.stopPropagation();
    close(true);
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    event.stopPropagation();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    if (!open.value) void show(step > 0 ? 0 : -1);
    else focusAt(at === -1 ? (step > 0 ? 0 : -1) : at + step);
  }
};

const closeUnlessWithin = (event: MouseEvent) => {
  if (event.target instanceof Node && root.value?.contains(event.target)) return;
  open.value = false;
};

onMounted(() => document.addEventListener('click', closeUnlessWithin));
onBeforeUnmount(() => document.removeEventListener('click', closeUnlessWithin));
</script>

<template>
  <div ref="root" class="gl-relative gl-inline-flex">
    <RebasedButton
      category="tertiary"
      :class="toggleClass"
      :aria-expanded="open"
      :aria-controls="id"
      @click="open ? close(false) : show()"
      @keydown="keyed"
    >
      {{ toggleText }}
      <RebasedIcon name="chevron-down" />
    </RebasedButton>
    <ul v-show="open" :id="id" :class="[DISCLOSURE_PANEL, PLACEMENTS[placement]]">
      <li v-for="item in items" :key="item.href">
        <a
          :href="item.href"
          :aria-current="item.current ? 'page' : undefined"
          :class="disclosureItemClasses(item.current)"
          @keydown="keyed"
        >
          {{ item.text }}
        </a>
      </li>
    </ul>
  </div>
</template>
