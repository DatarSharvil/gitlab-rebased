<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import RebasedButton from '../components/rebased/RebasedButton.vue';
import GameLockup from './game/GameLockup.vue';
import { letGoOfPointer } from './game/input';
import { padded } from './game/levelText';
import type { StoryLevel } from './storyLevels';

const {
  popped = undefined,
  menu = false,
  toast,
  toastAt = null,
} = defineProps<{
  story: StoryLevel;
  done: boolean;
  carried: readonly boolean[];
  popped?: number;
  toast: { text: string; key: number } | null;
  menu?: boolean;
  toastAt?: { x: number; y: number } | null;
}>();

const hud = useTemplateRef<HTMLElement>('hud');
const toastElement = useTemplateRef<HTMLElement>('toastElement');
const toastSize = ref({ width: 0, height: 0 });
const EDGE = 18;
const ABOVE_HEAD = 18;
const TOP_BAND = 64;

watch(
  () => [toast?.key, toastAt !== null],
  async () => {
    await nextTick();
    const element = toastElement.value;
    if (element) toastSize.value = { width: element.offsetWidth, height: element.offsetHeight };
  },
  { flush: 'post' },
);

const toastStyle = computed(() => {
  const holder = hud.value;
  if (!toastAt || !holder) return undefined;
  const { width, height } = toastSize.value;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const floor = holder.clientHeight - (coarse ? 84 : 12) - height;
  let x = Math.min(Math.max(toastAt.x, EDGE + width / 2), holder.clientWidth - EDGE - width / 2);
  const y = Math.min(Math.max(toastAt.y - ABOVE_HEAD - height, TOP_BAND), floor);
  const caption = holder.parentElement?.querySelector('.caption')?.getBoundingClientRect();
  const origin = holder.getBoundingClientRect();
  if (caption && y < caption.bottom - origin.top && y + height > caption.top - origin.top)
    x = Math.max(x, caption.right - origin.left + EDGE + width / 2);
  return { left: `${x}px`, top: `${y}px` };
});

defineEmits<{ skip: []; restart: []; menu: [] }>();
</script>

<template>
  <div ref="hud" class="hud">
    <div class="top-left" aria-hidden="true"><GameLockup /></div>
    <div class="top-right" aria-hidden="true">
      {{ padded(story.hud.number) }}<i> / {{ story.hud.total }}</i>
    </div>
    <div :class="['objective', { done }]" aria-hidden="true">
      <s></s><span>{{ story.objective }}</span>
    </div>
    <div
      v-if="toast"
      :key="toast.key"
      ref="toastElement"
      :class="['toast', { near: toastStyle }]"
      :style="toastStyle"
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
  font: 500 12px / 1 var(--f-mono);
  letter-spacing: 0.08em;
}
.top-right i {
  font-style: normal;
  color: var(--fg2);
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
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--fg2);
  text-shadow:
    0 1px 0 rgba(11, 12, 34, 0.6),
    0 0 8px rgba(11, 12, 34, 0.6);
}
.objective s {
  text-decoration: none;
  display: inline-block;
  width: 6px;
  height: 6px;
  border: 1px solid var(--fg2);
}
.objective.done s {
  background: var(--fg);
  border-color: var(--fg);
}
.objective.done span {
  color: var(--fg3);
  text-decoration: line-through;
}
.toast {
  position: absolute;
  left: 50%;
  top: calc(52px + var(--st));
  transform: translateX(-50%);
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  white-space: nowrap;
  opacity: 0;
  animation: toast 2.6s steps(8) both;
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
    transform: translate(-50%, -4px);
  }
  12% {
    opacity: 1;
    transform: translate(-50%, 0);
  }
  20% {
    opacity: 0.4;
  }
  28%,
  85% {
    opacity: 1;
    transform: translate(-50%, 0);
  }
  100% {
    opacity: 0;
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
  font-size: 10px;
  letter-spacing: 0.08em;
}
.label b {
  color: var(--fg);
  font-weight: 600;
  font-size: 12px;
  letter-spacing: 0.06em;
}
.label i {
  font-style: normal;
  font-size: 12px;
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
  animation: pop 0.5s steps(4);
}
@keyframes pop {
  0% {
    background: var(--acc);
    box-shadow: 0 0 0 3px var(--acc);
  }
  60% {
    box-shadow: 0 0 0 6px transparent;
  }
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
.hud .control kbd {
  font-size: 10px;
  padding: 2px 4px 1px;
}
@media (max-width: 759px) {
  .label {
    display: none;
  }
  .toast {
    top: calc(48px + var(--st));
    font-size: 10px;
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
    transform: translateX(-50%);
  }
  .slots li.pop {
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
    font-size: 11px;
  }
  .top-right i {
    display: inline;
  }
  .objective {
    top: calc(15px + var(--st));
    font-size: 9px;
    display: flex;
  }
  .toast {
    top: calc(36px + var(--st));
    font-size: 10px;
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
    font-size: 9px;
  }
  .label b,
  .label i {
    font-size: 11px;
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
  .bottom-left,
  .toast {
    top: calc(32px + var(--st));
  }
}
</style>

<style>
.read-louder .hud .objective {
  font-size: 13px;
  color: var(--fg);
}
.read-louder .hud .objective s {
  width: 8px;
  height: 8px;
  border-color: var(--fg);
}
.read-louder .hud .toast {
  font-size: 14px;
}
.read-louder .hud .top-right {
  font-size: 14px;
}
.read-louder .hud .label {
  font-size: 12px;
}
.read-louder .hud .label b,
.read-louder .hud .label i {
  font-size: 14px;
}
@media (max-width: 759px) {
  .read-louder .hud .toast {
    font-size: 12px;
  }
}
@media (max-height: 520px) and (orientation: landscape) {
  .read-louder .hud .objective {
    font-size: 11px;
  }
  .read-louder .hud .objective s {
    width: 7px;
    height: 7px;
  }
  .read-louder .hud .top-right {
    font-size: 12px;
  }
  .read-louder .hud .label {
    font-size: 11px;
  }
  .read-louder .hud .label b,
  .read-louder .hud .label i {
    font-size: 12px;
  }
  .read-louder .hud .toast {
    left: auto;
    right: max(18px, var(--sr));
    top: calc(68px + var(--st));
    font-size: 12px;
    animation-name: toast-aside;
  }
}
@media (max-height: 330px) and (orientation: landscape) {
  .read-louder .hud .toast {
    top: calc(60px + var(--st));
  }
}
@keyframes toast-aside {
  0% {
    opacity: 0;
    transform: translateY(-4px);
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
.read-near .hud .toast.near {
  right: auto;
  padding: 5px 8px;
  background: rgba(11, 12, 34, 0.72);
  animation-name: read-toast-near;
}
@keyframes read-toast-near {
  0% {
    opacity: 0;
    transform: translate(-50%, 4px);
  }
  12% {
    opacity: 1;
    transform: translate(-50%, 0);
  }
  20% {
    opacity: 0.4;
  }
  28%,
  85% {
    opacity: 1;
    transform: translate(-50%, 0);
  }
  100% {
    opacity: 0;
  }
}

.read-highlight .hud .objective.done s {
  animation: read-flash-fill 0.4s steps(4);
}
.read-highlight .hud .objective.done span {
  animation: read-flash-text 0.4s steps(4);
}
.read-highlight .hud .slots li.pop {
  animation: read-flash-slot 0.4s steps(4);
}
.read-highlight .hud .popping .label b {
  animation: read-flash-text 0.4s steps(4);
}
@keyframes read-flash-fill {
  0% {
    background: var(--acc);
    border-color: var(--acc);
    box-shadow: 0 0 0 4px var(--acc);
  }
}
@keyframes read-flash-text {
  0% {
    color: var(--acc);
    text-shadow: 0 0 10px var(--acc);
  }
}
@keyframes read-flash-slot {
  0% {
    background: var(--acc);
    box-shadow: 0 0 0 4px var(--acc);
  }
}
@media (prefers-reduced-motion: reduce) {
  .read-louder .hud .toast,
  .read-near .hud .toast.near {
    animation: none;
    opacity: 1;
  }
  .read-near .hud .toast.near {
    transform: translateX(-50%);
  }
  .read-highlight .hud .objective.done s,
  .read-highlight .hud .objective.done span,
  .read-highlight .hud .slots li.pop,
  .read-highlight .hud .popping .label b {
    animation: none;
  }
}
@media (prefers-reduced-motion: reduce) and (max-height: 520px) and (orientation: landscape) {
  .read-louder .hud .toast:not(.near) {
    transform: none;
  }
}
.read-highlight .caption h2.landed b {
  animation: read-flash-box 0.4s steps(4);
}
.read-highlight .caption p.counter.step b {
  animation: read-flash-count 0.4s steps(4);
}
@keyframes read-flash-box {
  0%,
  24%,
  50%,
  74% {
    background-image: linear-gradient(var(--acc), var(--acc));
  }
  25%,
  49%,
  75%,
  100% {
    background-image: linear-gradient(var(--fg), var(--fg));
  }
}
@keyframes read-flash-count {
  0% {
    color: var(--acc);
    text-shadow: 0 0 10px var(--acc);
  }
}
@media (prefers-reduced-motion: reduce) {
  .read-highlight .caption h2.landed b,
  .read-highlight .caption p.counter.step b {
    animation: none;
  }
}
</style>
