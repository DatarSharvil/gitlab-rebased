import { defineStore } from 'pinia'
import { ref } from 'vue'
import { darkModeChangeEvent } from './utils'

export const useDarkModeStore = defineStore('darkMode', () => {
  const isDark = ref(document.documentElement.classList.contains("dark"))

  function init() {
    // We listen for dark mode changes from the Astro component, which is triggered by the `DarkModeToggle.astro` component
    window.addEventListener(darkModeChangeEvent, ((event: CustomEvent) => {
      isDark.value = event.detail
    }) as EventListener)
  }

  return {
    isDark,
    init
  }
})