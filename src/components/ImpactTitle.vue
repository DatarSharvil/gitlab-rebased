<script setup lang="ts">
import { createPinia } from "pinia";
import { computed, onMounted, ref } from "vue";
import { useDarkModeStore } from "./stores/darkMode";

const isVisible = ref(true);
const isMobile = ref(false);

const toggleVisibility = () => {
    isVisible.value = !isVisible.value;
};

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
    darkModeStore.init();

    const handleResize = () => {
        isMobile.value = window.innerWidth < 640;
    };

    window.addEventListener("resize", handleResize);
    handleResize();
});

const isDark = computed(() => darkModeStore.isDark);

const props = defineProps<{
    year: string;
}>();
</script>

<template>
    <Transition
        enter-active-class="transition-all duration-500 ease-out"
        leave-active-class="transition-all duration-500 ease-in"
        enter-from-class="opacity-0 transform -translate-y-4"
        leave-to-class="opacity-0 transform -translate-y-4"
    >
        <div v-show="isVisible" class="impact-title-container">
            <div class="impact-title">
                <div class="title-content" :class="{ dark: isDark, mobile: isMobile }">
                    <h1
                        class="flex flex-col items-center font-black tracking-tight"
                        :class="isMobile ? 'text-3xl' : 'text-5xl'"
                    >
                        <div class="flex items-center gap-2 sm:gap-4">
                            <span class="bg-gradient-text">{{ props.year }}</span>
                            <span class="bg-gradient-text">Impact</span>
                            <div class="info-tooltip group">
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    class="info-icon"
                                    :class="{ dark: isDark, mobile: isMobile }"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                >
                                    <circle cx="12" cy="12" r="10" stroke-width="2" />
                                    <path d="M12 16v-4" stroke-width="2" stroke-linecap="round" />
                                    <circle cx="12" cy="8" r="1" fill="currentColor" />
                                </svg>
                                <div class="tooltip-content" :class="{ dark: isDark, mobile: isMobile }">
                                    <p>This graph visualizes how your work connects to other GitLab items.</p>
                                    <ul>
                                        <li>• Purple nodes are epics</li>
                                        <li>• Blue nodes are issues</li>
                                        <li>• Green nodes are merge requests</li>
                                    </ul>
                                    <p>Click nodes to highlight connections, double-click for details.</p>
                                </div>
                            </div>
                        </div>
                        <span class="subtitle" :class="{ dark: isDark, mobile: isMobile }"
                            >This is how your work in {{ props.year }} relates to the bigger picture.</span
                        >
                    </h1>
                    <!-- Toggle button -->
                    <button
                        class="absolute -right-3 -top-3 p-2 rounded-full transition-all duration-200 pointer-events-auto hover:rotate-90 transform"
                        :class="isDark ? 'bg-neutral-800/30 hover:bg-neutral-800/50' : 'bg-white/30 hover:bg-white/50'"
                        @click="toggleVisibility"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            class="h-4 w-4"
                            :class="isDark ? 'text-neutral-300' : 'text-neutral-600'"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                        >
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M6 18L18 6M6 6l12 12"
                            />
                        </svg>
                    </button>
                </div>
            </div>
        </div>
    </Transition>

    <!-- Show button when title is hidden -->
    <Transition
        enter-active-class="transition-all duration-300 ease-out"
        leave-active-class="transition-all duration-300 ease-in"
        enter-from-class="opacity-0 transform translate-y-4"
        leave-to-class="opacity-0 transform translate-y-4"
    >
        <button
            v-show="!isVisible"
            class="fixed top-20 right-4 z-40 p-2 rounded-full transition-all duration-200"
            :class="isDark ? 'bg-neutral-800/30 hover:bg-neutral-800/50' : 'bg-white/30 hover:bg-white/50'"
            @click="toggleVisibility"
        >
            <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-5 w-5"
                :class="isDark ? 'text-neutral-300' : 'text-neutral-600'"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
            >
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
    content: "";
    position: absolute;
    inset: 0;
    border-radius: 1.5rem;
    background: rgba(255, 255, 255, 0.1);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    border: 1px solid rgba(255, 255, 255, 0.1);
}

.title-content.mobile::before {
    border-radius: 1rem;
}

.title-content.dark::before {
    background: transparent;
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    border: none;
}

.bg-gradient-text {
    position: relative;
    background: linear-gradient(45deg, #6666c4 0%, #fc6d26 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    animation: gradient 8s ease infinite;
    background-size: 200% 200%;
    line-height: 1;
    filter: drop-shadow(0 0 20px rgba(102, 102, 196, 0.3));
}

.subtitle {
    position: relative;
    font-size: 1.25rem;
    font-weight: normal;
    margin-top: 0.75rem;
    color: #4b5563;
    opacity: 0.9;
}

.subtitle.mobile {
    font-size: 1rem;
    margin-top: 0.5rem;
    max-width: 280px;
    text-align: center;
}

.subtitle.dark {
    color: #ffffff;
    opacity: 0.9;
    font-family: "Inter", sans-serif;
    font-weight: normal;
    line-height: 1.5;
}

.info-tooltip {
    position: relative;
    display: inline-block;
    pointer-events: auto;
}

.info-icon {
    width: 24px;
    height: 24px;
    color: #6b7280;
    transition: all 0.2s ease;
    opacity: 0.7;
}

.info-icon.mobile {
    width: 20px;
    height: 20px;
}

.info-icon.dark {
    color: rgba(255, 255, 255, 0.7);
}

.info-tooltip:hover .info-icon {
    color: #fc6d26;
    opacity: 1;
    transform: scale(1.1);
}

.info-tooltip:hover .info-icon.dark {
    color: #6666c4;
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
    background: rgba(255, 255, 255, 0.1);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 0.75rem;
    box-shadow:
        0 4px 6px -1px rgba(0, 0, 0, 0.1),
        0 2px 4px -2px rgba(0, 0, 0, 0.1),
        0 0 0 1px rgba(255, 255, 255, 0.1);
    opacity: 0;
    transition: all 0.3s ease;
    font-size: 0.875rem;
    font-weight: normal;
    font-family: "Inter", sans-serif;
    color: #1f2937;
    text-align: left;
    line-height: 1.5;
    z-index: 45;
}

.tooltip-content.mobile {
    max-width: 250px;
    font-size: 0.8125rem;
    padding: 0.75rem;
}

.tooltip-content.dark {
    background: rgba(17, 24, 39, 0.4);
    border-color: rgba(255, 255, 255, 0.05);
    color: rgba(255, 255, 255, 0.9);
    box-shadow:
        0 4px 6px -1px rgba(0, 0, 0, 0.2),
        0 2px 4px -2px rgba(0, 0, 0, 0.2),
        0 0 0 1px rgba(255, 255, 255, 0.05);
    font-family: "Inter", sans-serif;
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
    font-family: "Inter", sans-serif;
}

@keyframes gradient {
    0% {
        background-position: 0% 50%;
    }
    50% {
        background-position: 100% 50%;
    }
    100% {
        background-position: 0% 50%;
    }
}
</style>
