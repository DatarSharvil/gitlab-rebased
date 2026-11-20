<script setup lang="ts">
import { measure } from '../components/measure';
import RebasedButton from '../components/rebased/RebasedButton.vue';
import type { Pill } from './invitation';

const { pill, whoseYear } = defineProps<{
  pill: Pill;
  whoseYear: string;
}>();
</script>

<template>
  <RebasedButton
    :class="['invite-pill', pill.placement]"
    :href="pill.href"
    @click="measure('create_own', { placement: pill.placement })"
  >
    <span v-if="pill.placement === 'start'" class="whose">{{ whoseYear }} ·</span>
    <b>Play your own</b>
    <span aria-hidden="true">→</span>
  </RebasedButton>
</template>

<style scoped>
.invite-pill {
  display: flex;
  align-items: center;
  gap: 12px;
  height: auto;
  min-height: 0;
  padding: 12px 18px;
  border: 0;
  border-radius: 0;
  background: var(--fg);
  color: #18171d;
  font: 500 14px / 1.3 var(--f-sans);
  text-decoration: none;
}
.invite-pill:hover {
  background: #fff;
  color: #18171d;
}
.invite-pill:focus-visible {
  outline: 2px solid var(--fg);
  outline-offset: 3px;
}
.invite-pill.start {
  flex-wrap: wrap;
  row-gap: 4px;
  max-width: 100%;
  white-space: normal;
  text-align: left;
}
.invite-pill.level {
  position: absolute;
  left: 50%;
  bottom: calc(84px + var(--sb, 0px));
  z-index: 5;
  transform: translateX(-50%);
  gap: 8px;
  padding: 6px 10px;
  background: rgba(11, 12, 34, 0.78);
  box-shadow: inset 0 0 0 1px var(--fg3);
  color: var(--fg);
  font: 500 11px / 1.3 var(--f-mono);
  letter-spacing: 0.04em;
  white-space: nowrap;
}
.invite-pill.level:hover {
  background: rgba(11, 12, 34, 0.92);
  color: var(--fg);
}
.invite-pill b {
  font-weight: 500;
}
.whose {
  min-width: 0;
  font: 500 11px / 1.3 var(--f-mono);
  letter-spacing: 0.06em;
  opacity: 0.7;
  overflow-wrap: anywhere;
}
</style>
