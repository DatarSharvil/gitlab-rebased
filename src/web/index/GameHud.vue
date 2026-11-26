<script setup lang="ts">
import RebasedButton from '../components/rebased/RebasedButton.vue';
import GameLockup from './game/GameLockup.vue';
import { letGoOfPointer } from './game/input';
import { padded } from './game/levelText';
import type { StoryLevel } from './storyLevels';

const {
  popped = undefined,
  menu = false,
  sound = true,
  toastAt = null,
} = defineProps<{
  story: StoryLevel;
  done: boolean;
  carried: readonly boolean[];
  popped?: number;
  toast: { text: string; key: number } | null;
  toastAt?: { left: number; top: number } | null;
  menu?: boolean;
  sound?: boolean;
}>();

defineEmits<{ skip: []; restart: []; menu: []; sound: [] }>();
</script>

<template>
  <div class="hud">
    <div class="top-left" aria-hidden="true"><GameLockup /></div>
    <div class="top-right" aria-hidden="true">
      <span v-if="story.hud.sample" class="sample">{{ story.hud.sample }}</span>{{ padded(story.hud.number)
      }}<i> / {{ story.hud.total }}</i>
    </div>
    <div :class="['objective', { done }]" aria-hidden="true">
      <s></s><span>{{ story.objective }}</span>
    </div>
    <div
      v-if="toast"
      :key="toast.key"
      :class="['toast', { placed: toastAt }]"
      :style="toastAt && { left: `${toastAt.left}px`, top: `${toastAt.top}px` }"
      aria-hidden="true"
    >
      {{ toast.text }}
    </div>
    <div :class="['bottom-left', { popping: popped !== undefined }]" aria-hidden="true">
      <div class="label">
        <span>Artifacts</span><b>{{ padded(carried.filter(Boolean).length) }}</b><i>/ {{ padded(carried.length) }}</i>
      </div>
      <ul class="slots">
        <li v-for="(got, index) in carried" :key="index" :class="{ got, pop: index === popped }"></li>
      </ul>
    </div>
    <div class="bottom-right">
      <RebasedButton
        category="tertiary"
        size="small"
        :class="['control', { off: !sound }]"
        :aria-pressed="sound"
        aria-keyshortcuts="M"
        @click="
          letGoOfPointer($event);
          $emit('sound');
        "
        >Sound <span class="state" aria-hidden="true">{{ sound ? 'on' : 'off' }}</span>
        <kbd aria-hidden="true">M</kbd></RebasedButton
      >
      <RebasedButton
        category="tertiary"
        size="small"
        class="control"
        aria-keyshortcuts="N"
        @click="
          letGoOfPointer($event);
          $emit('skip');
        "
        >Skip level <kbd aria-hidden="true">N</kbd></RebasedButton
      >
      <RebasedButton
        category="tertiary"
        size="small"
        class="control"
        @click="
          letGoOfPointer($event);
          $emit('restart');
        "
        >Restart <kbd aria-hidden="true">R</kbd></RebasedButton
      >
      <RebasedButton
        v-if="menu"
        category="tertiary"
        size="small"
        class="control"
        @click="
          letGoOfPointer($event);
          $emit('menu');
        "
        >Menu <kbd aria-hidden="true">Esc</kbd></RebasedButton
      >
    </div>
  </div>
</template>

<style scoped>
.hud {
  position: absolute;
  inset: 0;
  z-index: 5;
  pointer-events: none;
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.06em;
  color: var(--fg);
}
.top-left {
  position: absolute;
  left: max(24px, var(--sl));
  top: calc(24px + var(--st));
  height: 20px;
}
.top-right {
  position: absolute;
  right: max(24px, var(--sr));
  top: calc(28px + var(--st));
  font: 500 14px / 1 var(--f-mono);
  letter-spacing: 0.08em;
}
.top-right i {
  font-style: normal;
  color: var(--fg2);
}
.sample {
  margin-right: 12px;
  padding: 3px 6px;
  border: 1px solid var(--fg2);
  font-size: 11px;
  vertical-align: 2px;
}
.objective {
  position: absolute;
  left: 50%;
  top: calc(28px + var(--st));
  transform: translateX(-50%);
  display: flex;
  gap: 10px;
  align-items: center;
  white-space: nowrap;
  font-size: 13px;
  letter-spacing: 0.08em;
  color: var(--fg);
  text-shadow:
    0 1px 0 rgba(11, 12, 34, 0.6),
    0 0 8px rgba(11, 12, 34, 0.6);
}
.objective s {
  text-decoration: none;
  display: inline-block;
  width: 8px;
  height: 8px;
  border: 1px solid var(--fg);
}
.objective.done s {
  background: var(--fg);
  border-color: var(--fg);
  animation: flash-fill 0.4s steps(4);
}
.objective.done span {
  color: var(--fg3);
  text-decoration: line-through;
  animation: flash-text 0.4s steps(4);
}
.toast {
  position: absolute;
  left: 0;
  top: 0;
  visibility: hidden;
  padding: 5px 8px;
  background: rgba(11, 12, 34, 0.72);
  font: 500 14px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  white-space: nowrap;
  opacity: 0;
  animation: toast 2.6s steps(8) both;
}
.toast.placed {
  visibility: visible;
}
.toast::before {
  content: "";
  display: inline-block;
  width: 4px;
  height: 4px;
  background: var(--acc);
  margin-right: 10px;
  vertical-align: middle;
}
@keyframes toast {
  0% {
    opacity: 0;
    transform: translateY(4px);
  }
  12% {
    opacity: 1;
    transform: none;
  }
  20% {
    opacity: 0.4;
  }
  28%,
  85% {
    opacity: 1;
    transform: none;
  }
  100% {
    opacity: 0;
  }
}
@keyframes flash-fill {
  0% {
    background: var(--acc);
    border-color: var(--acc);
    box-shadow: 0 0 0 4px var(--acc);
  }
}
@keyframes flash-text {
  0% {
    color: var(--acc);
    text-shadow: 0 0 10px var(--acc);
  }
}
.bottom-left {
  position: absolute;
  left: max(24px, var(--sl));
  bottom: calc(24px + var(--sb));
}
.label {
  display: flex;
  gap: 0.6em;
  align-items: baseline;
  margin-bottom: 9px;
  color: var(--fg2);
  font-size: 12px;
  letter-spacing: 0.08em;
}
.label b {
  color: var(--fg);
  font-weight: 600;
  font-size: 14px;
  letter-spacing: 0.06em;
}
.label i {
  font-style: normal;
  font-size: 14px;
  letter-spacing: 0.06em;
}
.slots {
  display: flex;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.slots li {
  width: 4px;
  height: 4px;
  background: var(--fg3);
}
.slots li.got {
  background: var(--fg);
}
.slots li.pop {
  animation: flash-fill 0.4s steps(4);
}
.popping .label b {
  animation: flash-text 0.4s steps(4);
}
.bottom-right {
  position: absolute;
  right: max(24px, var(--sr));
  bottom: calc(24px + var(--sb));
  display: flex;
  align-items: center;
  gap: 18px;
}
.control {
  pointer-events: auto;
  gap: 8px;
  min-height: 0;
  padding: 6px 0;
  border: 0;
  border-bottom: 1px solid transparent;
  border-radius: 0;
  background: transparent;
  font: 500 10px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  color: var(--fg2);
}
.control:hover {
  color: var(--fg);
  border-bottom-color: var(--fg3);
}
.control:focus-visible {
  outline: 2px solid var(--fg);
  outline-offset: 2px;
  box-shadow: none;
}
.control .state {
  display: inline-block;
  min-width: 3ch;
  color: var(--fg);
}
.control.off .state {
  color: var(--fg2);
}
.hud .control kbd {
  font-size: 10px;
  padding: 2px 4px 1px;
}
@media (max-width: 759px) {
  .label {
    display: none;
  }
  .toast {
    font-size: 12px;
  }
  .objective {
    display: none;
  }
  .top-right i {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .toast {
    animation: none;
    opacity: 1;
  }
  .objective.done s,
  .objective.done span,
  .slots li.pop,
  .popping .label b {
    animation: none;
  }
}
@media (pointer: coarse) {
  .bottom-left,
  .bottom-right {
    bottom: calc(96px + var(--sb));
  }
  .control {
    min-height: 44px;
    padding: 10px 6px;
  }
}
@media (max-height: 520px) and (orientation: landscape) {
  .top-left {
    left: max(18px, var(--sl));
    top: calc(14px + var(--st));
    height: 15px;
  }
  .top-right {
    right: max(18px, var(--sr));
    top: calc(15px + var(--st));
    font-size: 12px;
  }
  .top-right i {
    display: inline;
  }
  .objective {
    top: calc(15px + var(--st));
    font-size: 11px;
    display: flex;
  }
  .objective s {
    width: 7px;
    height: 7px;
  }
  .toast {
    font-size: 12px;
  }
  .bottom-left {
    left: auto;
    right: max(18px, var(--sr));
    top: calc(36px + var(--st));
    bottom: auto;
    text-align: right;
  }
  .label {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 6px;
    font-size: 11px;
  }
  .label b,
  .label i {
    font-size: 12px;
  }
  .slots {
    justify-content: flex-end;
  }
  .bottom-right {
    left: 50%;
    right: auto;
    bottom: calc(22px + var(--sb));
    transform: translateX(-50%);
    gap: 14px;
  }
  .bottom-right kbd {
    display: none;
  }
}
@media (max-height: 330px) and (orientation: landscape) {
  .bottom-right {
    bottom: calc(16px + var(--sb));
  }
  .bottom-left {
    top: calc(32px + var(--st));
  }
}
</style>
