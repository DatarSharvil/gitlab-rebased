<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from 'vue';
import RebasedButton from '../components/rebased/RebasedButton.vue';
import EnterMark from './game/EnterMark.vue';
import GameLockup from './game/GameLockup.vue';
import { type LoaderStep, loaderMark } from './game/run';

const { steps, step, t, per, word, u, ready, warping, handle, year } = defineProps<{
  steps: readonly LoaderStep[];
  step: number;
  t: number;
  per: number;
  word: string;
  u: number;
  ready: boolean;
  warping: boolean;
  handle: string;
  year: string;
}>();

defineEmits<{ start: [] }>();

const start = useTemplateRef<{ $el: HTMLElement }>('start');

const hex = (index: number) => `0x${String(index).padStart(4, '0')}`;
const stamp = (seconds: number) => `[${seconds.toFixed(3).padStart(6, ' ')}]`;
const stateOf = (index: number) =>
  index < step ? (index === steps.length - 1 ? 'ok last' : 'ok') : index === step ? 'run' : '';
const running = () => {
  const current = steps[Math.min(step, steps.length - 1)];
  return current ? `${hex(Math.min(step, steps.length - 1))}  ${current.label}` : '';
};

watch(
  () => ready,
  async (now) => {
    if (!now) return;
    await nextTick();
    start.value?.$el.focus({ preventScroll: true });
  },
  { immediate: true },
);
</script>

<template>
  <section :class="['gate', { warping }]" aria-label="Loading your year">
    <div class="gchrome" aria-hidden="true">
      <span class="lk"><GameLockup /></span><span class="st"><i></i>online</span>
    </div>
    <div class="gword">
      <b :class="{ ready }" aria-hidden="true"
        ><i class="gchip"><span></span><span></span></i><span class="gwt">{{ word }}</span></b
      ><span class="gl-sr-only" aria-live="polite">{{ ready ? 'Your year is ready. Start your run.' : '' }}</span>
    </div>
    <div class="gmeta" aria-hidden="true"><span>{{ loaderMark(year) }}</span><span>@{{ handle }}</span></div>
    <div :class="['gstack', { ready }]">
      <div class="glog" role="progressbar" aria-label="Loading your year" :aria-valuenow="Math.round(u * 100)">
        <ol>
          <li v-for="(each, index) in steps" :key="each.label" :class="stateOf(index)">
            <b>{{ hex(index) }}</b
            ><u>{{ index < step ? stamp((index + 1) * per) : index === step ? stamp(t) : '[  ....]' }}</u
            ><span>{{ each.label }}</span
            ><em
              ><template v-if="index < step">{{ each.value }}</template
              ><s v-else-if="index === step" class="gspin"><i></i><i></i><i></i><i></i></s></em
            ><i>{{ index < step ? 'OK' : '' }}</i>
          </li>
        </ol>
      </div>
      <RebasedButton ref="start" class="gbar gstart" :disabled="!ready || warping" @click="$emit('start')">
        <span class="gbart">{{ ready ? 'Start your run' : running() }}</span
        ><span class="gkey" aria-hidden="true"><EnterMark /></span>
      </RebasedButton>
    </div>
  </section>
</template>

<style scoped>
.gate {
  position: absolute;
  inset: 0;
  z-index: 9;
  color: var(--fg);
  font-family: var(--f-mono);
}
.gchrome {
  position: absolute;
  left: max(24px, var(--sl));
  right: max(24px, var(--sr));
  top: calc(24px + var(--st));
  display: flex;
  justify-content: space-between;
  align-items: center;
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  color: var(--fg2);
}
.gchrome .lk {
  display: block;
  height: 20px;
  color: var(--fg);
}
.gchrome .st i {
  display: inline-block;
  width: 6px;
  height: 6px;
  background: var(--mint, #84d4b6);
  margin-right: 8px;
  vertical-align: middle;
}
.gword {
  position: absolute;
  left: 50%;
  top: 40%;
  transform: translate(-50%, -50%);
  text-align: center;
}
.gword b {
  display: flex;
  align-items: center;
  gap: 0.22em;
  font: 600 clamp(48px, 8vw, 120px) / 1 var(--f-sans);
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.05em;
  text-shadow: 0 0 30px rgba(247, 247, 245, 0.22);
}
.gword::after {
  content: "";
  position: absolute;
  left: 50%;
  bottom: -0.08em;
  width: 100%;
  height: 1px;
  background: var(--fg);
  transform-origin: left center;
  opacity: 0;
  pointer-events: none;
  animation: gline 0.35s steps(1, end) 0.35s both;
}
.gchip {
  position: relative;
  display: inline-block;
  width: 0.44em;
  height: 0.44em;
  margin-right: 0.12em;
  flex: none;
  --gu: 0.44em;
  transform: scaleX(-1);
  animation: gcontent 0.01s steps(1, end) 0.35s both;
}
.gchip::before,
.gchip::after {
  content: "";
  position: absolute;
  display: none;
  background: var(--fg);
}
.gchip::before {
  right: 0;
  top: 0;
  width: 0.17em;
  height: 0.17em;
}
.gchip::after {
  left: 0;
  bottom: 0;
  width: 0.26em;
  height: 0.26em;
}
.gchip span {
  position: absolute;
  background: var(--fg);
  animation: blocksRelay 1.5s linear infinite;
}
.gchip span + span {
  animation-delay: -0.75s;
}
.ready .gchip span {
  display: none;
}
.ready .gchip::before,
.ready .gchip::after {
  display: block;
}
.gwt {
  animation: gcontent 0.01s steps(1, end) 0.63s both;
}
.gmeta {
  position: absolute;
  left: 50%;
  top: calc(40% - 15vh - 32px);
  transform: translateX(-50%);
  width: 46vw;
  display: flex;
  justify-content: space-between;
  font: 500 10px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  color: var(--fg2);
}
.gmeta > * {
  animation: gcontent 0.01s steps(1, end) 0.7s both;
}
.gmeta > *:last-child {
  animation-delay: 0.77s;
}
.gstack {
  position: absolute;
  left: 50%;
  top: calc(49.5% + 28px);
  transform: translateX(-50%);
  width: max(320px, 27.6vw);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.glog {
  animation: gcontent 0.01s steps(1, end) 0.95s both;
}
.glog ol {
  margin: 0;
  padding: 0;
  list-style: none;
  font: 500 12px / 1.9 var(--f-mono);
}
.glog li {
  display: none;
  grid-template-columns: auto auto 1fr auto auto;
  gap: 12px;
  color: var(--fg3);
  font-variant-numeric: tabular-nums;
}
.glog li.run,
.glog li.last {
  display: grid;
}
.glog li b {
  font-weight: 500;
  color: var(--fg3);
}
.glog li u {
  text-decoration: none;
  color: var(--fg3);
}
.glog li.run {
  color: var(--fg);
}
.glog li.run u {
  color: var(--fg2);
}
.glog li.ok {
  color: var(--fg2);
}
.glog li em {
  font-style: normal;
  text-align: right;
}
.glog li.ok em,
.glog li.last em {
  color: var(--fg);
}
.glog li em s {
  text-decoration: none;
}
.glog li > i {
  font-style: normal;
  color: var(--acc);
  min-width: 2ch;
}
.glog li.ok > i {
  color: var(--mint, #84d4b6);
}
.gspin {
  display: inline-grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  width: 9px;
  height: 9px;
  vertical-align: -1px;
  color: var(--acc);
}
.gspin i {
  background: currentColor;
  animation: gspinf 0.8s steps(1) infinite;
}
.gspin i:nth-child(2) {
  animation-delay: -0.6s;
}
.gspin i:nth-child(4) {
  animation-delay: -0.4s;
}
.gspin i:nth-child(3) {
  animation-delay: -0.2s;
}
.gstack .gstart {
  display: none;
}
.gstack.ready .glog {
  display: none;
}
.gstack.ready .gstart {
  display: flex;
  animation: gclip 0.35s steps(1, end) both;
}
.gbar {
  position: relative;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  height: 48px;
  padding: 0 48px 0 24px;
  border: 0;
  border-radius: 0;
  background: var(--fg);
  color: #18171d;
  font: 500 14px / 1.5 var(--f-sans);
  letter-spacing: -0.01em;
  cursor: pointer;
  box-shadow: none;
}
.gbar:hover {
  background: #fff;
}
.gbar:focus-visible {
  outline: 2px solid var(--acc);
  outline-offset: 2px;
}
.gbar[disabled] {
  background: rgba(247, 247, 245, 0.1);
  color: var(--fg2);
}
.gbart {
  flex: 0 1 auto;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-align: center;
}
.gstack.ready .gbart {
  animation: gcontent 0.01s steps(1, end) 0.28s both;
}
.gkey {
  position: absolute;
  right: 0;
  top: 0;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  background: #18171d;
}
.gkey::before {
  content: "";
  grid-area: 1 / 1;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--fg);
}
.gkey svg {
  grid-area: 1 / 1;
  position: relative;
  z-index: 1;
  color: #18171d;
}
.gbar[disabled] .gkey {
  background: rgba(247, 247, 245, 0.08);
}
.gbar[disabled] .gkey::before {
  background: transparent;
}
.gbar[disabled] .gkey svg {
  color: var(--fg3);
}
.warping .gstart {
  animation: gshellout 0.21s steps(1, end) 0.04s both;
  color: transparent;
}
.warping .gstart > span,
.warping .gmeta > *,
.warping .gwt,
.warping .gchip {
  animation: ghide 0.01s steps(1, end) both;
}
.warping .gword::after {
  animation: glineout 0.21s steps(1, end) 0.05s both;
}
@keyframes gcontent {
  0% {
    visibility: hidden;
  }
  100% {
    visibility: visible;
  }
}
@keyframes ghide {
  to {
    visibility: hidden;
  }
}
@keyframes gline {
  0% {
    opacity: 0;
  }
  25% {
    opacity: 1;
    transform: translateX(-50%) scaleX(0.12);
  }
  50% {
    opacity: 1;
    transform: translateX(-50%) scaleX(0.55);
  }
  75% {
    opacity: 1;
    transform: translateX(-50%) scaleX(1);
  }
  100% {
    opacity: 0;
    transform: translateX(-50%) scaleX(1);
  }
}
@keyframes glineout {
  0% {
    opacity: 1;
    transform: translateX(-50%) scaleX(1);
  }
  50% {
    opacity: 1;
    transform: translateX(-50%) scaleX(0.4);
  }
  100% {
    opacity: 0;
    transform: translateX(-50%) scaleX(0);
  }
}
@keyframes gclip {
  0% {
    clip-path: inset(0 0 100% 0);
  }
  20% {
    clip-path: inset(0 0 calc(100% - 1px) 0);
  }
  40%,
  100% {
    clip-path: none;
  }
}
@keyframes gshellout {
  0% {
    clip-path: none;
    background: rgba(24, 23, 29, 0.9);
  }
  33% {
    clip-path: none;
    background: transparent;
  }
  66% {
    clip-path: inset(0 0 calc(100% - 1px) 0);
    background: var(--fg);
  }
  100% {
    clip-path: inset(0 0 100% 0);
  }
}
@keyframes gspinf {
  0% {
    opacity: 1;
  }
  25% {
    opacity: 0;
  }
  100% {
    opacity: 0;
  }
}
@keyframes blocksRelay {
  0% {
    left: 0;
    top: calc(var(--gu) * 0.85);
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0;
  }
  2% {
    left: 0;
    top: calc(var(--gu) * 0.85);
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0.1562;
  }
  4% {
    left: 0;
    top: calc(var(--gu) * 0.85);
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0.5;
  }
  6% {
    left: 0;
    top: calc(var(--gu) * 0.85);
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0.8438;
  }
  8% {
    left: 0;
    top: calc(var(--gu) * 0.85);
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 1;
  }
  16.5% {
    left: 0;
    top: calc(var(--gu) * 0.7406);
    width: calc(var(--gu) * 0.2594);
    height: calc(var(--gu) * 0.2594);
    opacity: 1;
  }
  25% {
    left: 0;
    top: calc(var(--gu) * 0.5);
    width: calc(var(--gu) * 0.5);
    height: calc(var(--gu) * 0.5);
    opacity: 1;
  }
  33.5% {
    left: 0;
    top: calc(var(--gu) * 0.2594);
    width: calc(var(--gu) * 0.7406);
    height: calc(var(--gu) * 0.7406);
    opacity: 1;
  }
  42% {
    left: 0;
    top: calc(var(--gu) * 0.15);
    width: calc(var(--gu) * 0.85);
    height: calc(var(--gu) * 0.85);
    opacity: 1;
  }
  46% {
    left: calc(var(--gu) * 0.0234);
    top: calc(var(--gu) * 0.1266);
    width: calc(var(--gu) * 0.85);
    height: calc(var(--gu) * 0.85);
    opacity: 1;
  }
  50% {
    left: calc(var(--gu) * 0.075);
    top: calc(var(--gu) * 0.075);
    width: calc(var(--gu) * 0.85);
    height: calc(var(--gu) * 0.85);
    opacity: 1;
  }
  54% {
    left: calc(var(--gu) * 0.1266);
    top: calc(var(--gu) * 0.0234);
    width: calc(var(--gu) * 0.85);
    height: calc(var(--gu) * 0.85);
    opacity: 1;
  }
  58% {
    left: calc(var(--gu) * 0.15);
    top: 0;
    width: calc(var(--gu) * 0.85);
    height: calc(var(--gu) * 0.85);
    opacity: 1;
  }
  66.5% {
    left: calc(var(--gu) * 0.2594);
    top: 0;
    width: calc(var(--gu) * 0.7406);
    height: calc(var(--gu) * 0.7406);
    opacity: 1;
  }
  75% {
    left: calc(var(--gu) * 0.5);
    top: 0;
    width: calc(var(--gu) * 0.5);
    height: calc(var(--gu) * 0.5);
    opacity: 1;
  }
  83.5% {
    left: calc(var(--gu) * 0.7406);
    top: 0;
    width: calc(var(--gu) * 0.2594);
    height: calc(var(--gu) * 0.2594);
    opacity: 1;
  }
  92% {
    left: calc(var(--gu) * 0.85);
    top: 0;
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 1;
  }
  94% {
    left: calc(var(--gu) * 0.85);
    top: 0;
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0.8438;
  }
  96% {
    left: calc(var(--gu) * 0.85);
    top: 0;
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0.5;
  }
  98% {
    left: calc(var(--gu) * 0.85);
    top: 0;
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0.1562;
  }
  100% {
    left: 0;
    top: calc(var(--gu) * 0.85);
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0;
  }
}
@media (max-width: 759px) {
  .gstack {
    width: min(88vw, 360px);
  }
  .glog ol {
    font-size: 11px;
  }
  .glog li {
    gap: 9px;
  }
  .glog li u {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .gword::after,
  .gchip,
  .gwt,
  .gmeta > *,
  .glog,
  .gspin i,
  .gstack.ready .gstart,
  .gstack.ready .gbart,
  .warping .gstart,
  .warping .gstart > span,
  .warping .gmeta > *,
  .warping .gwt,
  .warping .gchip,
  .warping .gword::after {
    animation: none;
  }
  .gchip span {
    display: none;
  }
  .gchip::before,
  .gchip::after {
    display: block;
  }
}
</style>
