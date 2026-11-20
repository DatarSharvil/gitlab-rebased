<script setup lang="ts">
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import EnterMark from '~/web/index/game/EnterMark.vue';

const { start = false } = defineProps<{ start?: boolean }>();
</script>

<template>
  <RebasedButton :class="['gbar', { start }]">
    <span v-if="!start" class="gcaret" aria-hidden="true"></span>
    <span class="gbart"><slot /></span>
    <span class="gkey" aria-hidden="true"><EnterMark /></span>
  </RebasedButton>
</template>

<style scoped>
.gbar {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 48px;
  padding: 0 0 0 24px;
  border: 0;
  border-radius: 0;
  background: rgba(5, 4, 8, 0.64);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  color: var(--fg);
  font: 400 14px / 1.5 var(--f-sans);
  letter-spacing: -0.01em;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.gbar::before {
  content: "";
  position: absolute;
  inset: 0;
  background: rgba(5, 4, 8, 0);
  transition: background 0.25s;
}
.gbar:hover::before {
  background: rgba(5, 4, 8, 0.18);
}
.gbar > * {
  position: relative;
}
.gbar:focus-visible {
  outline: 2px solid var(--gate-focus, var(--fg));
  outline-offset: 2px;
  box-shadow: none;
}
.gcaret {
  flex: none;
  width: 2px;
  height: 21px;
  background: #f636b3;
}
.gbar:not(:hover) .gcaret {
  animation: gblink 1.6s steps(1) infinite;
}
@keyframes gblink {
  0%,
  55% {
    opacity: 1;
  }
  60%,
  95% {
    opacity: 0.15;
  }
}
.gbart {
  flex: 1;
}
.gkey {
  display: grid;
  flex: none;
  place-items: center;
  width: 48px;
  height: 48px;
  background: var(--fg);
}
.gkey::before {
  content: "";
  grid-area: 1 / 1;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #050408;
  transition: transform 0.2s;
}
.gkey :deep(svg) {
  grid-area: 1 / 1;
  color: var(--fg);
}
.start {
  justify-content: center;
  padding: 0 48px 0 24px;
  background: var(--fg);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  color: #18171d;
  font-weight: 500;
}
.start:hover {
  background: #fff;
  color: #18171d;
}
.start::before {
  display: none;
}
.start .gbart {
  flex: 0 1 auto;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  text-align: center;
}
.start .gkey {
  position: absolute;
  right: 0;
  top: 0;
  background: #18171d;
}
.start .gkey::before {
  background: var(--fg);
}
.start .gkey :deep(svg) {
  position: relative;
  z-index: 1;
  color: #18171d;
}
.gbar:hover .gkey::before {
  transform: scale(1.12);
}
@media (prefers-reduced-motion: reduce) {
  .gbar:not(:hover) .gcaret {
    animation: none;
  }
  .gkey::before {
    transition: none;
  }
}
</style>
