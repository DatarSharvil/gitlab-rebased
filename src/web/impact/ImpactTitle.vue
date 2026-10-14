<script setup lang="ts">
import { ref } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import { useIsMobile } from '../components/composables/useIsMobile';
import RebasedButton from '../components/rebased/RebasedButton.vue';
import RebasedIcon from '../components/rebased/RebasedIcon.vue';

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
                <RebasedIcon name="information-o" :size="isMobile ? 16 : 24" class="info-icon" />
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
          <RebasedButton
            category="tertiary"
            icon="close"
            aria-label="Hide the heading"
            class="gl-absolute -gl-right-4 -gl-top-4 gl-pointer-events-auto hover:gl-rotate-90"
            @click="toggleVisibility"
          />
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
    <RebasedButton
      v-show="!isVisible"
      icon="chevron-down"
      aria-label="Show the heading"
      class="gl-fixed gl-top-11 gl-right-5 gl-z-4"
      @click="toggleVisibility"
    />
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
  color: var(--gl-icon-color-subtle);
  transition: all 0.2s ease;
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
