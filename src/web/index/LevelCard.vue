<script setup lang="ts">
defineProps<{ shown: boolean; light: boolean; number: string; name: string; objective: string }>();
</script>

<template>
  <div :class="['card', { on: shown, light }]" aria-hidden="true">
    <div>
      <i v-if="number">{{ number }}</i><b>{{ name }}</b><span v-if="objective">{{ objective }}</span>
    </div>
  </div>
</template>

<style scoped>
.card {
  position: absolute;
  inset: 0;
  z-index: 7;
  display: grid;
  place-items: center;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.2s steps(2);
}
.card.on {
  opacity: 1;
}
.card div {
  position: absolute;
  inset: 0;
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.06em;
  color: var(--fg);
}
.card i {
  font-style: normal;
  position: absolute;
  left: max(28px, 5vw);
  top: calc(15vh + var(--st));
  background: var(--fg);
  color: var(--bg);
  padding: 6px 8px;
  font-weight: 600;
}
.card b {
  position: absolute;
  left: 0;
  right: 0;
  top: 40%;
  transform: translateY(-50%);
  text-align: center;
  font: 600 clamp(44px, 8.5vw, 136px) / 0.92 var(--f-sans);
  letter-spacing: -0.05em;
  text-wrap: balance;
  padding: 0 6vw;
}
.card span {
  position: absolute;
  left: max(28px, 5vw);
  bottom: calc(14vh + var(--sb));
  letter-spacing: 0.06em;
  opacity: 0.75;
}
.card.light div {
  color: var(--bg);
}
.card.light i {
  background: var(--bg);
  color: var(--fg);
}
@media (prefers-reduced-motion: reduce) {
  .card {
    transition: none;
  }
}
@media (max-height: 520px) and (orientation: landscape) {
  .card i {
    top: calc(14px + var(--st));
    left: max(18px, var(--sl));
    font-size: 10px;
  }
  .card b {
    font-size: clamp(30px, 11vh, 60px);
  }
  .card span {
    left: max(18px, var(--sl));
    bottom: calc(22px + var(--sb));
    font-size: 10px;
  }
}
@media (max-height: 330px) and (orientation: landscape) {
  .card b {
    font-size: clamp(26px, 12vh, 44px);
  }
}
</style>
