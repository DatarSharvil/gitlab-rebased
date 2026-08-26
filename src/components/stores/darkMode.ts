import { defineStore } from "pinia";
import { ref } from "vue";

export const useDarkModeStore = defineStore("darkMode", () => {
    const isDark = ref(false);

    function updateDarkMode() {
        isDark.value = document.documentElement.classList.contains("dark");
    }

    function init() {
        updateDarkMode();

        const observer = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                if (mutation.attributeName === "class") {
                    updateDarkMode();
                }
            }
        });

        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ["class"],
        });
    }

    function toggle() {
        const newIsDark = document.documentElement.classList.toggle("dark");
        localStorage.theme = newIsDark ? "dark" : "light";
        isDark.value = newIsDark;
    }

    return {
        isDark,
        init,
        toggle,
    };
});
