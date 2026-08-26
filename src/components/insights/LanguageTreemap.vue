<script setup lang="ts">
import { TreemapChart } from "echarts/charts";
import { TitleComponent, TooltipComponent } from "echarts/components";
import { use } from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { gsap } from "gsap";
import { computed, onMounted, ref } from "vue";
import VChart from "vue-echarts";
import type { z } from "zod";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";

use([CanvasRenderer, TreemapChart, TitleComponent, TooltipComponent]);

type MergeRequests = z.infer<typeof mergeRequestsSchema>;

const props = defineProps<{
    authoredMergeRequests: MergeRequests;
}>();

const containerRef = ref<HTMLElement | null>(null);
const isDark = ref(false);

// Common file extension to language mapping
const extensionToLanguage: Record<string, string> = {
    // JavaScript/TypeScript
    js: "JavaScript",
    jsx: "JavaScript",
    ts: "TypeScript",
    tsx: "TypeScript",
    mjs: "JavaScript",
    cjs: "JavaScript",
    // Web
    vue: "Vue",
    svelte: "Svelte",
    html: "HTML",
    css: "CSS",
    scss: "SCSS",
    sass: "Sass",
    less: "Less",
    // Backend
    py: "Python",
    rb: "Ruby",
    php: "PHP",
    java: "Java",
    kt: "Kotlin",
    scala: "Scala",
    go: "Go",
    rs: "Rust",
    c: "C",
    cpp: "C++",
    cc: "C++",
    h: "C/C++",
    hpp: "C++",
    cs: "C#",
    swift: "Swift",
    m: "Objective-C",
    // Data/Config
    json: "JSON",
    yaml: "YAML",
    yml: "YAML",
    toml: "TOML",
    xml: "XML",
    sql: "SQL",
    graphql: "GraphQL",
    gql: "GraphQL",
    // Shell/Scripts
    sh: "Shell",
    bash: "Shell",
    zsh: "Shell",
    fish: "Shell",
    ps1: "PowerShell",
    // Documentation
    md: "Markdown",
    mdx: "MDX",
    rst: "reStructuredText",
    // Other
    dockerfile: "Docker",
    tf: "Terraform",
    ex: "Elixir",
    exs: "Elixir",
    erl: "Erlang",
    hs: "Haskell",
    clj: "Clojure",
    r: "R",
    lua: "Lua",
    dart: "Dart",
};

// Language colors (matching GitHub language colors)
const languageColors: Record<string, string> = {
    JavaScript: "#f1e05a",
    TypeScript: "#3178c6",
    Vue: "#41b883",
    Python: "#3572A5",
    Ruby: "#701516",
    Go: "#00ADD8",
    Rust: "#dea584",
    Java: "#b07219",
    "C++": "#f34b7d",
    C: "#555555",
    "C#": "#178600",
    PHP: "#4F5D95",
    Swift: "#F05138",
    Kotlin: "#A97BFF",
    Scala: "#c22d40",
    HTML: "#e34c26",
    CSS: "#563d7c",
    SCSS: "#c6538c",
    JSON: "#292929",
    YAML: "#cb171e",
    Shell: "#89e051",
    Markdown: "#083fa1",
    Docker: "#384d54",
    SQL: "#e38c00",
    GraphQL: "#e10098",
    Elixir: "#6e4a7e",
    Haskell: "#5e5086",
    Svelte: "#ff3e00",
    Terraform: "#5c4ee5",
    Dart: "#00B4AB",
};

// Aggregate languages from file changes (only public MRs have diffStats)
const languageData = computed(() => {
    const langCounts = new Map<string, { lines: number; files: number }>();

    props.authoredMergeRequests.publicMergeRequests.forEach((mr) => {
        mr.diffStats.forEach((file: { path: string; additions: number; deletions: number }) => {
            const parts = file.path.split(".");
            if (parts.length > 1) {
                const ext = parts[parts.length - 1].toLowerCase();
                const language = extensionToLanguage[ext];
                if (language) {
                    const existing = langCounts.get(language) || { lines: 0, files: 0 };
                    existing.lines += file.additions + file.deletions;
                    existing.files++;
                    langCounts.set(language, existing);
                }
            }
        });
    });

    return Array.from(langCounts.entries())
        .map(([name, data]) => ({
            name,
            value: data.files,
            lines: data.lines,
            files: data.files,
            color: languageColors[name] || "#6366f1",
        }))
        .sort((a, b) => b.value - a.value);
});

// Top language
const topLanguage = computed(() => {
    if (languageData.value.length === 0) return null;
    return languageData.value[0];
});

// Total files
const totalFiles = computed(() => {
    return languageData.value.reduce((sum, lang) => sum + lang.value, 0);
});

const chartOption = computed(() => {
    if (languageData.value.length === 0) {
        return {
            title: {
                text: "No language data available",
                left: "center",
                top: "center",
                textStyle: { color: "#9ca3af" },
            },
        };
    }

    return {
        tooltip: {
            backgroundColor: isDark.value ? "rgba(23, 23, 23, 0.95)" : "rgba(0, 0, 0, 0.8)",
            borderColor: "transparent",
            textStyle: { color: isDark.value ? "#e5e5e5" : "#fff" },
            formatter: (params: any) => {
                const percent = ((params.value / totalFiles.value) * 100).toFixed(1);
                return `<strong>${params.name}</strong><br/>
                ${params.value.toLocaleString()} files (${percent}%)<br/>
                ${params.data.lines.toLocaleString()} lines`;
            },
        },
        series: [
            {
                type: "treemap",
                data: languageData.value.map((lang) => ({
                    name: lang.name,
                    value: lang.value,
                    files: lang.files,
                    lines: lang.lines,
                    itemStyle: {
                        color: lang.color,
                        borderColor: isDark.value ? "#171717" : "#fff",
                        borderWidth: 2,
                        gapWidth: 2,
                    },
                })),
                roam: false,
                nodeClick: false,
                breadcrumb: { show: false },
                label: {
                    show: true,
                    formatter: "{b}",
                    fontSize: 12,
                    fontWeight: "bold",
                    color: "#fff",
                    textShadowColor: isDark.value ? "rgba(0,0,0,0.7)" : "rgba(0,0,0,0.5)",
                    textShadowBlur: 4,
                },
                upperLabel: { show: false },
                itemStyle: {
                    borderRadius: 6,
                },
                levels: [
                    {
                        itemStyle: {
                            borderWidth: 0,
                            gapWidth: 4,
                        },
                    },
                ],
                animationDuration: 1500,
                animationEasing: "cubicOut",
            },
        ],
    };
});

onMounted(() => {
    // Check for dark mode
    isDark.value = document.documentElement.classList.contains("dark");

    // Watch for dark mode changes
    const observer = new MutationObserver(() => {
        isDark.value = document.documentElement.classList.contains("dark");
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    if (containerRef.value) {
        gsap.fromTo(
            containerRef.value,
            { opacity: 0, y: 30 },
            { opacity: 1, y: 0, duration: 0.8, ease: "power2.out", delay: 0.5 },
        );
    }
});
</script>

<template>
    <div ref="containerRef" class="p-6 h-full flex flex-col">
        <div class="flex items-start justify-between mb-4">
            <div>
                <h2 class="text-xl font-bold text-neutral-900 dark:text-white mb-1">Languages Used</h2>
                <p class="text-sm text-neutral-500 dark:text-neutral-400">Your code by programming language</p>
            </div>
            <div v-if="topLanguage" class="text-right">
                <div class="text-sm text-neutral-500 dark:text-neutral-400">Top language</div>
                <div class="flex items-center gap-2 justify-end">
                    <div class="w-3 h-3 rounded-full" :style="{ backgroundColor: topLanguage.color }"></div>
                    <span class="text-lg font-bold text-neutral-900 dark:text-white">
                        {{ topLanguage.name }}
                    </span>
                </div>
            </div>
        </div>

        <div class="flex-1 min-h-[280px]">
            <VChart :option="chartOption" autoresize class="w-full h-full" />
        </div>

        <!-- Language legend -->
        <div class="mt-4 flex flex-wrap gap-2">
            <div
                v-for="lang in languageData.slice(0, 6)"
                :key="lang.name"
                class="flex items-center gap-1.5 px-2 py-1 rounded-full bg-neutral-100 dark:bg-neutral-800 text-xs"
            >
                <div class="w-2.5 h-2.5 rounded-full" :style="{ backgroundColor: lang.color }"></div>
                <span class="text-neutral-700 dark:text-neutral-300">{{ lang.name }}</span>
                <span class="text-neutral-500">{{ ((lang.value / totalFiles) * 100).toFixed(0) }}%</span>
            </div>
        </div>
    </div>
</template>
