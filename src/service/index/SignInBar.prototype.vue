<!-- PROTOTYPE, not for main: EnterBar's prompt with the GitLab tanuki placed four ways. -->
<script setup lang="ts">
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import RebasedIcon from '~/web/components/rebased/RebasedIcon.vue';
import TanukiMark from './TanukiMark.prototype.vue';

export type Mark = 'today' | 'lead' | 'caret' | 'key' | 'branded';

const { mark } = defineProps<{ mark: Mark }>();
</script>

<template>
  <RebasedButton :class="['enter', mark === 'branded' ? 'branded' : 'prompt']">
    <span v-if="mark === 'today' || mark === 'caret' || mark === 'key'" class="caret" aria-hidden="true"></span>
    <TanukiMark v-if="mark === 'lead' || mark === 'branded'" :size="22" />
    <RebasedIcon v-if="mark === 'caret'" name="tanuki" :size="16" />
    <span class="label"><slot /></span>
    <span v-if="mark !== 'branded'" :class="['key', { tanuki: mark === 'key' }]">
      <TanukiMark v-if="mark === 'key'" :size="22" />
      <svg
        v-else
        aria-hidden="true"
        viewBox="0 0 16 16"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="square"
      >
        <path d="M13 3v6H4" />
        <path d="M7 6 4 9l3 3" />
      </svg>
    </span>
  </RebasedButton>
</template>

<style scoped>
.enter {
  position: relative;
  display: flex;
  width: 100%;
  height: 48px;
  padding: 0 48px 0 24px;
  border: 0;
  border-radius: 0;
  font: 400 14px / 1.5 var(--f-sans);
  letter-spacing: -0.01em;
  text-decoration: none;
  justify-content: flex-start;
  gap: 10px;
}
.enter:focus-visible {
  outline: 2px solid var(--gate-focus, var(--fg));
  outline-offset: 2px;
  box-shadow: none;
}
.label {
  overflow: hidden;
  text-overflow: ellipsis;
}
.prompt {
  background: rgba(5, 4, 8, 0.64);
  backdrop-filter: blur(20px);
  color: var(--fg);
}
.prompt:hover {
  background: rgba(5, 4, 8, 0.7);
}
.branded {
  justify-content: center;
  padding: 0 24px;
  background: var(--fg);
  color: #18171d;
  font-weight: 500;
  letter-spacing: normal;
}
.branded:hover {
  background: #fff;
}
.key {
  position: absolute;
  inset: 0 0 0 auto;
  display: grid;
  place-items: center;
  width: 48px;
  background: currentColor;
}
.key::before {
  content: "";
  grid-area: 1 / 1;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #050408;
}
.key.tanuki {
  background: transparent;
}
.key.tanuki::before {
  display: none;
}
.key > svg {
  position: relative;
  grid-area: 1 / 1;
}
.caret {
  flex: none;
  width: 2px;
  height: 21px;
  background: #f636b3;
}
@media (prefers-reduced-motion: no-preference) {
  .prompt:not(:hover) .caret {
    animation: blink 1.6s steps(1) infinite;
  }
  .key::before,
  .key.tanuki > svg {
    transition: transform 0.2s;
  }
  .prompt:hover .key::before,
  .prompt:hover .key.tanuki > svg {
    transform: scale(1.12);
  }
}
@keyframes blink {
  60% {
    opacity: 0.15;
  }
}
</style>
