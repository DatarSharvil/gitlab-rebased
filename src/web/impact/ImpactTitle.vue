<script setup lang="ts">
import { ref } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import { useIsMobile } from '../components/composables/useIsMobile';

const props = defineProps<{
  year: string;
  capabilities: RunCapabilities;
}>();
const isVisible = ref(true);
const isMobile = useIsMobile();

const toggleVisibility = () => {
  isVisible.value = !isVisible.value;
};
</script>

<template>
  <Transition
    enter-active-class="gl-transition-all gl-duration-slow gl-ease"
    leave-active-class="gl-transition-all gl-duration-slow gl-ease"
    enter-from-class="gl-opacity-0 gl-transform -gl-translate-y-5"
    leave-to-class="gl-opacity-0 gl-transform -gl-translate-y-5"
  >
    <div v-show="isVisible" class="impact-title-container">
      <div class="impact-title">
        <div class="title-content" :class="{ mobile: isMobile }">
          <h1
            class="gl-flex gl-flex-col gl-items-center gl-font-[900] gl-tracking-tight"
            :class="isMobile ? 'gl-text-size-h-display gl-leading-36' : 'gl-text-[3rem] gl-leading-44'"
          >
            <div class="gl-flex gl-items-center gl-gap-3 sm:gl-gap-5">
              <span class="gl-text-heading">{{ props.year }}</span>
              <span class="gl-text-heading">Impact</span>
              <div class="info-tooltip group">
                <svg
                  aria-hidden="true"
                  xmlns="http://www.w3.org/2000/svg"
                  class="info-icon"
                  :class="{ mobile: isMobile }"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                >
                  <circle cx="12" cy="12" r="10" stroke-width="2" />
                  <path d="M12 16v-4" stroke-width="2" stroke-linecap="round" />
                  <circle cx="12" cy="8" r="1" fill="currentColor" />
                </svg>
                <div class="tooltip-content" :class="{ mobile: isMobile }">
                  <p>This graph visualizes how your work connects to other GitLab items.</p>
                  <ul>
                    <li v-if="capabilities.epics">• Purple nodes are epics</li>
                    <li>• Blue nodes are issues</li>
                    <li>• Green nodes are merge requests</li>
                  </ul>
                  <p>Click nodes to highlight connections, double-click for details.</p>
                </div>
              </div>
            </div>
            <span class="subtitle" :class="{ mobile: isMobile }"
              >This is how your work in {{ props.year }} relates to the bigger picture.</span
            >
          </h1>
          <button
            type="button"
            class="gl-absolute -gl-right-4 -gl-top-4 gl-p-3 gl-rounded-full gl-transition-all gl-duration-medium gl-pointer-events-auto hover:gl-rotate-90 gl-transform gl-bg-default hover:gl-bg-strong"
            @click="toggleVisibility"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              class="gl-h-5 gl-w-5 gl-text-default"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <title>Hide the heading</title>
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  </Transition>

  <Transition
    enter-active-class="gl-transition-all gl-duration-[300ms] gl-ease"
    leave-active-class="gl-transition-all gl-duration-[300ms] gl-ease"
    enter-from-class="gl-opacity-0 gl-transform gl-translate-y-5"
    leave-to-class="gl-opacity-0 gl-transform gl-translate-y-5"
  >
    <button
      v-show="!isVisible"
      type="button"
      class="gl-fixed gl-top-11 gl-right-5 gl-z-4 gl-p-3 gl-rounded-full gl-transition-all gl-duration-medium gl-bg-default hover:gl-bg-strong"
      @click="toggleVisibility"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        class="gl-h-5 gl-w-5 gl-text-default"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <title>Show the heading</title>
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
      </svg>
    </button>
  </Transition>
</template>

<style scoped>
.impact-title-container {
  position: fixed;
  top: 5rem;
  left: 0;
  right: 0;
  z-index: 40;
  pointer-events: none;
  padding: 2rem 0;
}

.impact-title {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}

.title-content {
  position: relative;
  padding: 1.5rem 2.5rem;
  border-radius: 1.5rem;
  background: transparent;
}

.title-content.mobile {
  padding: 1rem 1.5rem;
  border-radius: 1rem;
}

.title-content::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 1.5rem;
  background: var(--gl-color-alpha-light-8);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid var(--gl-color-alpha-light-8);
}

.title-content.mobile::before {
  border-radius: 1rem;
}

:root.gl-dark .title-content::before {
  background: transparent;
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  border: none;
}

.subtitle {
  position: relative;
  font-size: 1.25rem;
  font-weight: normal;
  margin-top: 0.75rem;
  color: var(--gl-text-color-subtle);
}

.subtitle.mobile {
  font-size: 1rem;
  margin-top: 0.5rem;
  max-width: 280px;
  text-align: center;
}

.info-tooltip {
  position: relative;
  display: inline-block;
  pointer-events: auto;
}

.info-icon {
  width: 24px;
  height: 24px;
  color: var(--gl-icon-color-subtle);
  transition: all 0.2s ease;
}

.info-icon.mobile {
  width: 20px;
  height: 20px;
}

.info-tooltip:hover .info-icon {
  color: var(--gl-color-brand-orange-02p);
  transform: scale(1.1);
}

:root.gl-dark .info-tooltip:hover .info-icon {
  color: var(--gl-color-brand-purple-01p);
}

.tooltip-content {
  visibility: hidden;
  position: absolute;
  top: calc(100% + 10px);
  left: 50%;
  transform: translateX(-50%);
  width: max-content;
  max-width: 300px;
  padding: 1rem;
  background: var(--gl-background-color-overlap);
  border: 1px solid var(--gl-border-color-default);
  border-radius: 0.75rem;
  box-shadow: var(--gl-shadow-md);
  opacity: 0;
  transition: all 0.3s ease;
  font-size: 0.875rem;
  font-weight: normal;
  color: var(--gl-text-color-default);
  text-align: left;
  line-height: 1.5;
  z-index: 45;
}

.tooltip-content.mobile {
  max-width: 250px;
  font-size: 0.8125rem;
  padding: 0.75rem;
}

.tooltip-content ul {
  margin: 0.5rem 0;
  padding-left: 0.5rem;
}

.tooltip-content li {
  margin: 0.25rem 0;
  opacity: 0.9;
}

.info-tooltip:hover .tooltip-content {
  visibility: visible;
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}
</style>
