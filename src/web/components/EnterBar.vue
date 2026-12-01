<script setup lang="ts">
import type { IconName } from './rebased/icon';
import RebasedButton from './rebased/RebasedButton.vue';
import RebasedIcon from './rebased/RebasedIcon.vue';

const { prompt = false, icon = undefined } = defineProps<{ prompt?: boolean; icon?: IconName }>();
</script>

<template>
  <RebasedButton :class="['enter', { prompt }]">
    <span v-if="prompt" class="caret" aria-hidden="true"></span>
    <RebasedIcon v-if="icon" :name="icon" />
    <span class="label"><slot /></span>
    <span class="key">
      <svg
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
  width: min(100%, 360px);
  height: 48px;
  padding: 0 48px 0 24px;
  border: 0;
  border-radius: 0;
  background: var(--fg);
  color: #18171d;
  font: 500 14px / 1.5 var(--f-sans);
  letter-spacing: normal;
  text-decoration: none;
}
.enter:hover {
  background: #fff;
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
  background: var(--fg);
}
svg {
  position: relative;
  grid-area: 1 / 1;
}
.prompt {
  width: 100%;
  justify-content: flex-start;
  gap: 10px;
  background: rgba(5, 4, 8, 0.64);
  backdrop-filter: blur(20px);
  color: var(--fg);
  font-weight: 400;
  letter-spacing: -0.01em;
}
.prompt:hover {
  background: rgba(5, 4, 8, 0.7);
}
.prompt .key::before {
  background: #050408;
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
  .key::before {
    transition: transform 0.2s;
  }
  .prompt:hover .key::before {
    transform: scale(1.12);
  }
}
@keyframes blink {
  60% {
    opacity: 0.15;
  }
}
</style>
