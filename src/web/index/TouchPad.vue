<script setup lang="ts">
import RebasedButton from '../components/rebased/RebasedButton.vue';

type Thumb = 'left' | 'right' | 'jump';

const { drop = false } = defineProps<{ drop?: boolean }>();

const emit = defineEmits<{ hold: [thumb: Thumb, down: boolean]; drop: [] }>();

const down = (thumb: Thumb, event: PointerEvent) => {
  event.preventDefault();
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  emit('hold', thumb, true);
};

const up = (thumb: Thumb) => emit('hold', thumb, false);

const THUMBS = {
  left: [
    { thumb: 'left', label: 'Run left', glyph: '◀' },
    { thumb: 'right', label: 'Run right', glyph: '▶' },
  ],
  right: [{ thumb: 'jump', label: 'Jump; press again in the air to jump twice; hold to glide', glyph: '▲' }],
} as const;
</script>

<template>
  <div class="pad">
    <div v-for="(side, name) in THUMBS" :key="name">
      <RebasedButton
        v-if="drop && name === 'right'"
        class="thumb"
        tabindex="-1"
        aria-label="Drop through the ledge"
        @pointerdown.prevent="emit('drop')"
        @contextmenu.prevent
        >▼</RebasedButton
      >
      <RebasedButton
        v-for="{ thumb, label, glyph } in side"
        :key="thumb"
        class="thumb"
        tabindex="-1"
        :aria-label="label"
        @pointerdown="down(thumb, $event)"
        @pointerup="up(thumb)"
        @pointercancel="up(thumb)"
        @lostpointercapture="up(thumb)"
        @contextmenu.prevent
        >{{
          glyph
        }}</RebasedButton
      >
    </div>
  </div>
</template>

<style scoped>
.pad {
  position: absolute;
  z-index: 6;
  left: 0;
  right: 0;
  bottom: 0;
  display: none;
  justify-content: space-between;
  padding: 0 max(16px, var(--sl)) calc(16px + var(--sb)) max(16px, var(--sr));
  touch-action: none;
  -webkit-touch-callout: none;
}
.pad div {
  display: flex;
  gap: 8px;
}
.thumb {
  width: 60px;
  height: 60px;
  border-radius: 0;
  border-color: var(--fg3);
  background: rgba(11, 12, 34, 0.5);
  color: var(--fg);
  font: 500 18px var(--f-mono);
  letter-spacing: normal;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
}
.thumb:active {
  background: var(--fg);
  color: var(--bg);
}
@media (pointer: coarse) {
  .pad {
    display: flex;
  }
}
@media (max-height: 520px) and (orientation: landscape) {
  .pad {
    padding: 0 max(14px, var(--sl)) calc(12px + var(--sb)) max(14px, var(--sr));
  }
  .thumb {
    width: 56px;
    height: 56px;
    font-size: 16px;
  }
}
@media (max-height: 330px) and (orientation: landscape) {
  .pad {
    padding-bottom: calc(8px + var(--sb));
  }
  .thumb {
    width: 48px;
    height: 48px;
    font-size: 14px;
  }
}
</style>
