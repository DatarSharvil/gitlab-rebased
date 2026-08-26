<script setup lang="ts">
import { gsap } from "gsap";
import type { Swiper as SwiperType } from "swiper";
import { EffectCreative, Keyboard, Pagination } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/vue";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import "swiper/css";
import "swiper/css/effect-creative";
import "swiper/css/pagination";

import type { z } from "zod";
import { audioManager } from "../../lib/audioManager";
import type { epicsSchema } from "../../node/epics/epics_etl";
import type { issuesSchema } from "../../node/issues/issue_etl";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import type { userDetailsOutputSchema } from "../../node/user_info/user_details_etl";
import type { userInfoSchema } from "../../node/user_info/user_etl";
import { activeDayCount, daysInYear } from "../../utils/activityDays";
import { mean, mergeRequestDurationsInHours } from "../../utils/mergeRequestDurations";

type MergeRequests = z.infer<typeof mergeRequestsSchema>;
type Issues = z.infer<typeof issuesSchema>;
type Epics = z.infer<typeof epicsSchema>;
type UserInfo = z.infer<typeof userInfoSchema>;
type UserDetails = z.infer<typeof userDetailsOutputSchema>;

const props = defineProps<{
    authoredMergeRequests: MergeRequests;
    reviewedMergeRequests: MergeRequests;
    assignedMergeRequests: MergeRequests;
    issues: Issues;
    epics: Epics;
    userInfo: UserInfo;
    userDetails: UserDetails;
    gitlabYear: string;
}>();

const swiperRef = ref<SwiperType | null>(null);
const activeIndex = ref(0);
const isPlaying = ref(false);
const showMusicPrompt = ref(true);
const progress = ref(0);
const autoAdvanceInterval = ref<ReturnType<typeof setInterval> | null>(null);

// Sync state with global audio manager
const syncInterval = ref<ReturnType<typeof setInterval> | null>(null);

const toggleMusic = async () => {
    isPlaying.value = await audioManager.toggle();
    showMusicPrompt.value = false;
};

// Computed stats
const totalAuthoredMRs = computed(
    () =>
        props.authoredMergeRequests.publicMergeRequests.length +
        props.authoredMergeRequests.privateMergeRequests.length,
);

const totalReviewedMRs = computed(
    () =>
        props.reviewedMergeRequests.publicMergeRequests.length +
        props.reviewedMergeRequests.privateMergeRequests.length,
);

const totalIssues = computed(() => props.issues.publicIssues.length + props.issues.privateIssues.length);

const totalEpics = computed(() => props.epics.publicEpics.length + props.epics.privateEpics.length);

const totalLinesAdded = computed(() =>
    props.authoredMergeRequests.publicMergeRequests.reduce((sum, mr) => sum + mr.totalLinesAdded, 0),
);

const totalLinesDeleted = computed(() =>
    props.authoredMergeRequests.publicMergeRequests.reduce((sum, mr) => sum + mr.totalLinesDeleted, 0),
);

const uniqueProjects = computed(() => {
    const projects = new Set<string>();
    props.authoredMergeRequests.publicMergeRequests.forEach((mr) => projects.add(mr.projectName));
    props.reviewedMergeRequests.publicMergeRequests.forEach((mr) => projects.add(mr.projectName));
    return projects.size;
});

const uniqueCollaborators = computed(() => {
    const collaborators = new Set<string>();
    props.authoredMergeRequests.publicMergeRequests.forEach((mr) => {
        mr.reviewerUsernames.forEach((u) => collaborators.add(u));
        mr.commitCounts.forEach((c) => collaborators.add(c.author));
    });
    props.reviewedMergeRequests.publicMergeRequests.forEach((mr) => {
        collaborators.add(mr.authorUsername);
    });
    collaborators.delete(props.userInfo.username);
    collaborators.delete("gitlab-bot");
    return collaborators.size;
});

const topLanguages = computed(() => {
    const langMap = new Map<string, number>();
    props.authoredMergeRequests.publicMergeRequests.forEach((mr) => {
        mr.fileTypeCounts.forEach((ft) => {
            const ext = ft.extension || "other";
            langMap.set(ext, (langMap.get(ext) || 0) + ft.count);
        });
    });
    return Array.from(langMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6);
});

const activeDays = computed(() => activeDayCount(props, props.gitlabYear));
const activeDaysPercent = computed(() => Math.round((activeDays.value / daysInYear(props.gitlabYear)) * 100));

const busiestMonth = computed(() => {
    const monthMap = new Map<string, number>();
    props.authoredMergeRequests.publicMergeRequests.forEach((mr) => {
        if (mr.mergedAt) {
            const month = mr.mergedAt.substring(0, 7);
            monthMap.set(month, (monthMap.get(month) || 0) + 1);
        }
    });
    const sorted = Array.from(monthMap.entries()).sort((a, b) => b[1] - a[1]);
    if (sorted.length === 0) return { month: "N/A", count: 0 };
    const [month, count] = sorted[0];
    const date = new Date(month + "-01");
    return {
        month: date.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
        count,
    };
});

const mrCycleTimes = computed(() => mergeRequestDurationsInHours(props.authoredMergeRequests));
const averageMRCycleTime = computed(() => Math.round(mean(mrCycleTimes.value)));

const mostActiveProject = computed(() => {
    const projectMap = new Map<string, number>();
    props.authoredMergeRequests.publicMergeRequests.forEach((mr) => {
        projectMap.set(mr.projectName, (projectMap.get(mr.projectName) || 0) + 1);
    });
    const sorted = Array.from(projectMap.entries()).sort((a, b) => b[1] - a[1]);
    return sorted[0] || ["N/A", 0];
});

const totalComments = computed(() => {
    let count = 0;
    props.reviewedMergeRequests.publicMergeRequests.forEach((mr) => {
        mr.commentCounts.forEach((c) => {
            if (c.author === props.userInfo.username) count += c.numberOfComments;
        });
    });
    return count;
});

const codePersonality = computed(() => {
    const authored = totalAuthoredMRs.value;
    const reviewed = totalReviewedMRs.value;
    const ratio = reviewed / (authored || 1);

    if (ratio > 2)
        return {
            title: "The Guardian",
            emoji: "🛡️",
            desc: "You review more than you write. Quality is your middle name.",
        };
    if (ratio > 1)
        return { title: "The Mentor", emoji: "🎓", desc: "Balanced between creating and guiding. A true team player." };
    if (authored > 100)
        return { title: "The Machine", emoji: "🤖", desc: "Unstoppable productivity. Code flows through your veins." };
    if (totalLinesAdded.value > totalLinesDeleted.value * 2)
        return { title: "The Builder", emoji: "🏗️", desc: "You add more than you remove. Creating new worlds." };
    if (totalLinesDeleted.value > totalLinesAdded.value)
        return {
            title: "The Refactorer",
            emoji: "✨",
            desc: "Less is more. You make code better by making it smaller.",
        };
    return { title: "The Artisan", emoji: "🎨", desc: "Balanced and thoughtful. Every line has purpose." };
});

// Slide definitions
const slides = computed(() => [
    {
        id: "intro",
        gradient: "from-purple-600 via-pink-500 to-orange-400",
        content: "intro",
    },
    {
        id: "total-mrs",
        gradient: "from-blue-600 via-cyan-500 to-teal-400",
        content: "total-mrs",
    },
    {
        id: "lines-of-code",
        gradient: "from-green-500 via-emerald-500 to-teal-500",
        content: "lines-of-code",
    },
    {
        id: "active-days",
        gradient: "from-amber-500 via-orange-500 to-red-500",
        content: "active-days",
    },
    {
        id: "busiest-month",
        gradient: "from-violet-600 via-purple-500 to-fuchsia-500",
        content: "busiest-month",
    },
    {
        id: "collaborators",
        gradient: "from-rose-500 via-pink-500 to-purple-500",
        content: "collaborators",
    },
    {
        id: "top-project",
        gradient: "from-cyan-500 via-blue-500 to-indigo-500",
        content: "top-project",
    },
    {
        id: "languages",
        gradient: "from-lime-500 via-green-500 to-emerald-500",
        content: "languages",
    },
    {
        id: "code-reviews",
        gradient: "from-fuchsia-500 via-pink-500 to-rose-500",
        content: "code-reviews",
    },
    {
        id: "issues-epics",
        gradient: "from-indigo-500 via-purple-500 to-pink-500",
        content: "issues-epics",
    },
    {
        id: "cycle-time",
        gradient: "from-teal-500 via-cyan-500 to-blue-500",
        content: "cycle-time",
    },
    {
        id: "personality",
        gradient: "from-orange-500 via-red-500 to-pink-500",
        content: "personality",
    },
    {
        id: "outro",
        gradient: "from-purple-600 via-pink-500 to-orange-400",
        content: "outro",
    },
]);

const linkedInShareUrl = computed(() => {
    const currentUrl = encodeURIComponent(window.location.href);
    const title = encodeURIComponent(`My GitLab Wrapped ${props.gitlabYear}`);
    return `https://www.linkedin.com/sharing/share-offsite/?url=${currentUrl}&title=${title}`;
});

const onSwiper = (swiper: SwiperType) => {
    swiperRef.value = swiper;
};

const onSlideChange = (swiper: SwiperType) => {
    activeIndex.value = swiper.activeIndex;
    progress.value = 0;
    animateSlide(swiper.activeIndex);
};

const animateSlide = (index: number) => {
    const slideEl = document.querySelector(`[data-slide-index="${index}"]`);
    if (!slideEl) return;

    // Reset and animate elements
    const animatedEls = slideEl.querySelectorAll(".animate-in");
    gsap.set(animatedEls, { opacity: 0, y: 30 });
    gsap.to(animatedEls, {
        opacity: 1,
        y: 0,
        duration: 0.6,
        stagger: 0.15,
        ease: "power2.out",
    });

    // Animate numbers
    const numberEls = slideEl.querySelectorAll(".count-up");
    numberEls.forEach((el) => {
        const target = parseInt(el.getAttribute("data-target") || "0");
        gsap.fromTo(
            el,
            { textContent: 0 },
            {
                textContent: target,
                duration: 1.5,
                ease: "power2.out",
                snap: { textContent: 1 },
                onUpdate: () => {
                    el.textContent = Math.round(Number(el.textContent)).toLocaleString();
                },
            },
        );
    });
};

const startExperience = () => {
    showMusicPrompt.value = false;
    audioManager.start();
    isPlaying.value = true;
    animateSlide(0);
};

const skipMusic = () => {
    showMusicPrompt.value = false;
    audioManager.savePreference(false);
    animateSlide(0);
};

const goToSlide = (index: number) => {
    swiperRef.value?.slideTo(index);
};

const nextSlide = () => {
    swiperRef.value?.slideNext();
};

const prevSlide = () => {
    swiperRef.value?.slidePrev();
};

// Progress bar auto-advance (optional - can be disabled)
// const SLIDE_DURATION = 8000; // 8 seconds per slide

watch(activeIndex, () => {
    if (autoAdvanceInterval.value) {
        clearInterval(autoAdvanceInterval.value);
    }
    progress.value = 0;

    // Auto-advance disabled by default - uncomment to enable
    // autoAdvanceInterval.value = setInterval(() => {
    //   progress.value += 100 / (SLIDE_DURATION / 100);
    //   if (progress.value >= 100) {
    //     nextSlide();
    //   }
    // }, 100);
});

onMounted(() => {
    // Check if user has a saved music preference
    const savedPref = audioManager.loadPreference();

    if (savedPref === true) {
        // User previously enabled music - auto-start and skip prompt
        showMusicPrompt.value = false;
        if (!audioManager.isPlaying) {
            audioManager.start();
        }
        isPlaying.value = true;
        animateSlide(0);
    } else if (savedPref === false) {
        // User previously disabled music - skip prompt but don't play
        showMusicPrompt.value = false;
        animateSlide(0);
    }
    // If savedPref is null, show the prompt (first visit)

    // Sync local state with global audio manager
    syncInterval.value = setInterval(() => {
        isPlaying.value = audioManager.isPlaying;
    }, 500);
});

onUnmounted(() => {
    // Don't stop the music when leaving - let it persist across pages
    if (syncInterval.value) {
        clearInterval(syncInterval.value);
    }
    if (autoAdvanceInterval.value) {
        clearInterval(autoAdvanceInterval.value);
    }
});

const formatNumber = (n: number) => n.toLocaleString();

const extensionToLanguage: Record<string, string> = {
    ".ts": "TypeScript",
    ".js": "JavaScript",
    ".vue": "Vue",
    ".py": "Python",
    ".rb": "Ruby",
    ".go": "Go",
    ".rs": "Rust",
    ".java": "Java",
    ".md": "Markdown",
    ".json": "JSON",
    ".yaml": "YAML",
    ".yml": "YAML",
    ".css": "CSS",
    ".scss": "SCSS",
    ".html": "HTML",
    ".sh": "Shell",
    ".sql": "SQL",
};
</script>

<template>
    <!-- Music Prompt Modal -->
    <Transition name="fade">
        <div
            v-if="showMusicPrompt"
            class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
        >
            <div class="bg-neutral-900 rounded-2xl p-8 max-w-md mx-4 text-center border border-neutral-800">
                <div class="text-6xl mb-4">🎵</div>
                <h2 class="text-2xl font-bold text-white mb-2">Ready for your Wrapped?</h2>
                <p class="text-neutral-400 mb-6">This experience is best with sound. Enable 8-bit music?</p>
                <div class="flex gap-3 justify-center">
                    <button
                        class="px-6 py-3 bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-full font-semibold hover:scale-105 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 focus:ring-offset-neutral-900 transition-all duration-200"
                        @click="startExperience"
                    >
                        🔊 Yes, let's go!
                    </button>
                    <button
                        class="px-6 py-3 bg-neutral-700 text-white rounded-full font-semibold hover:bg-neutral-600 focus:outline-none focus:ring-2 focus:ring-neutral-500 focus:ring-offset-2 focus:ring-offset-neutral-900 transition-all duration-200"
                        @click="skipMusic"
                    >
                        🔇 No thanks
                    </button>
                </div>
            </div>
        </div>
    </Transition>

    <div class="wrapped-container h-screen w-full overflow-hidden bg-black relative">
        <!-- Progress indicators -->
        <div class="absolute top-4 left-4 right-4 z-30 flex gap-1">
            <div
                v-for="(slide, idx) in slides"
                :key="slide.id"
                class="h-1 flex-1 rounded-full bg-white/30 overflow-hidden cursor-pointer"
                @click="goToSlide(idx)"
            >
                <div
                    class="h-full bg-white transition-all duration-300"
                    :style="{
                        width: idx < activeIndex ? '100%' : idx === activeIndex ? `${progress}%` : '0%',
                    }"
                />
            </div>
        </div>

        <!-- Music toggle -->
        <button
            class="absolute top-12 right-4 z-30 p-3 rounded-full bg-white/10 backdrop-blur-sm hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/50 transition-all duration-200"
            @click="toggleMusic"
        >
            <span v-if="isPlaying" class="text-xl">🔊</span>
            <span v-else class="text-xl">🔇</span>
        </button>

        <!-- Navigation arrows -->
        <button
            v-if="activeIndex > 0"
            class="absolute left-4 top-1/2 -translate-y-1/2 z-30 p-3 rounded-full bg-white/10 backdrop-blur-sm hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/50 transition-all duration-200"
            @click="prevSlide"
        >
            <svg class="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
        </button>
        <button
            v-if="activeIndex < slides.length - 1"
            class="absolute right-4 top-1/2 -translate-y-1/2 z-30 p-3 rounded-full bg-white/10 backdrop-blur-sm hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/50 transition-all duration-200"
            @click="nextSlide"
        >
            <svg class="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
            </svg>
        </button>

        <!-- Swiper -->
        <Swiper
            :modules="[EffectCreative, Pagination, Keyboard]"
            :effect="'creative'"
            :creative-effect="{
                prev: { shadow: true, translate: ['-20%', 0, -1] },
                next: { translate: ['100%', 0, 0] },
            }"
            :keyboard="{ enabled: true }"
            :grab-cursor="true"
            class="h-full w-full"
            @swiper="onSwiper"
            @slide-change="onSlideChange"
        >
            <!-- Slide 1: Intro -->
            <SwiperSlide>
                <div
                    :data-slide-index="0"
                    class="h-full w-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-purple-600 via-pink-500 to-orange-400"
                >
                    <div class="text-center">
                        <h1 class="animate-in flex flex-col items-center gap-1">
                            <!-- GitLab text -->
                            <span class="text-5xl md:text-7xl font-black tracking-tight text-white"> GitLab </span>

                            <!-- Wrapped + Tanuki + Year -->
                            <div class="flex items-center gap-2 md:gap-4">
                                <span class="text-5xl md:text-7xl font-black tracking-tight text-white"> Wrapped </span>

                                <!-- Floating Tanuki icon with wrapped ribbon - white theme -->
                                <svg class="tanuki-icon w-16 h-16 md:w-20 md:h-20" viewBox="95 95 190 180" fill="none">
                                    <!-- Official GitLab Tanuki in white -->
                                    <path
                                        d="M265.26416,174.37243l-.2134-.55822-21.19899-55.30908c-.4236-1.08359-1.18542-1.99642-2.17699-2.62689-.98837-.63373-2.14749-.93253-3.32305-.87014-1.1689.06239-2.29195.48925-3.20809,1.21821-.90957.73554-1.56629,1.73047-1.87493,2.85346l-14.31327,43.80662h-57.90965l-14.31327-43.80662c-.30864-1.12299-.96536-2.11791-1.87493-2.85346-.91614-.72895-2.03911-1.15582-3.20809-1.21821-1.17548-.06239-2.33468.23641-3.32297.87014-.99166.63047-1.75348,1.5433-2.17707,2.62689l-21.19891,55.31237-.21348.55493c-6.28158,16.38521-.92929,34.90803,13.05891,45.48782.02621.01641.04922.03611.07552.05582l.18719.14119,32.29094,24.17392,15.97151,12.09024,9.71951,7.34871c2.34117,1.77316,5.57877,1.77316,7.92002,0l9.71943-7.34871,15.96822-12.09024,32.48142-24.31511c.02958-.02299.05588-.04269.08538-.06568,13.97834-10.57977,19.32735-29.09604,13.04905-45.47796Z"
                                        fill="white"
                                    />
                                    <path
                                        d="M265.26416,174.37243l-.2134-.55822c-10.5174,2.16062-20.20405,6.6099-28.49844,12.81593-.1346.0985-25.20497,19.05805-46.55171,35.19699,15.84998,11.98517,29.6477,22.40405,29.6477,22.40405l32.48142-24.31511c.02958-.02299.05588-.04269.08538-.06568,13.97834-10.57977,19.32735-29.09604,13.04905-45.47796Z"
                                        fill="rgba(255,255,255,0.85)"
                                    />
                                    <path
                                        d="M160.34962,244.23117l15.97151,12.09024,9.71951,7.34871c2.34117,1.77316,5.57877,1.77316,7.92002,0l9.71943-7.34871,15.96822-12.09024s-13.79772-10.41888-29.6477-22.40405c-15.85327,11.98517-29.65099,22.40405-29.65099,22.40405Z"
                                        fill="rgba(255,255,255,0.7)"
                                    />
                                    <path
                                        d="M143.44561,186.63014c-8.29111-6.20274-17.97446-10.65531-28.49507-12.81264l-.21348.55493c-6.28158,16.38521-.92929,34.90803,13.05891,45.48782.02621.01641.04922.03611.07552.05582l.18719.14119,32.29094,24.17392s13.79772-10.41888,29.65099-22.40405c-21.34673-16.13894-46.42031-35.09848-46.55499-35.19699Z"
                                        fill="rgba(255,255,255,0.85)"
                                    />
                                    <!-- Sparkle/shine effects around tanuki -->
                                    <g class="sparkles">
                                        <!-- Top right sparkle -->
                                        <path
                                            d="M270,130 L273,140 L283,143 L273,146 L270,156 L267,146 L257,143 L267,140 Z"
                                            fill="#FCA326"
                                        />
                                        <!-- Top left small sparkle -->
                                        <path
                                            d="M120,145 L122,150 L127,152 L122,154 L120,159 L118,154 L113,152 L118,150 Z"
                                            fill="#FFB84D"
                                            opacity="0.8"
                                        />
                                        <!-- Bottom sparkle -->
                                        <path
                                            d="M255,235 L257,242 L264,244 L257,246 L255,253 L253,246 L246,244 L253,242 Z"
                                            fill="#FCA326"
                                            opacity="0.9"
                                        />
                                    </g>
                                </svg>

                                <!-- Year -->
                                <span class="text-5xl md:text-7xl font-black tracking-tight tabular-nums text-white">
                                    {{ gitlabYear }}
                                </span>
                            </div>
                        </h1>

                        <!-- Decorative line -->
                        <div class="animate-in mt-6 w-32 h-1 rounded-full bg-white/50 mx-auto"></div>

                        <div class="animate-in mt-8 flex items-center gap-3 justify-center">
                            <img
                                :src="userInfo.avatarUrl"
                                :alt="userInfo.name"
                                width="64"
                                height="64"
                                fetchpriority="high"
                                decoding="async"
                                class="w-16 h-16 rounded-full border-4 border-white/50"
                            />
                            <div class="text-left">
                                <p class="text-white font-bold text-xl">{{ userInfo.name }}</p>
                                <p class="text-white/70">@{{ userInfo.username }}</p>
                            </div>
                        </div>
                        <p class="animate-in mt-8 text-white/60 text-sm">Tap or swipe to continue →</p>
                    </div>
                </div>
            </SwiperSlide>

            <!-- Slide 2: Total MRs -->
            <SwiperSlide>
                <div
                    :data-slide-index="1"
                    class="h-full w-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-blue-600 via-cyan-500 to-teal-400"
                >
                    <div class="text-center">
                        <!-- Merge Request Icon -->
                        <svg
                            class="animate-in w-16 h-16 md:w-20 md:h-20 mx-auto mb-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="white"
                            stroke-width="2"
                        >
                            <circle cx="18" cy="18" r="3" fill="white" stroke="white" />
                            <circle cx="6" cy="6" r="3" fill="white" stroke="white" />
                            <path d="M13 6h3a2 2 0 0 1 2 2v7" stroke="white" stroke-linecap="round" />
                            <path d="M6 9v6" stroke="white" stroke-linecap="round" />
                        </svg>
                        <p class="animate-in text-white/80 text-xl mb-4">This year you shipped</p>
                        <div
                            class="animate-in text-8xl md:text-9xl font-black text-white count-up"
                            :data-target="totalAuthoredMRs"
                        >
                            0
                        </div>
                        <p class="animate-in text-3xl text-white/90 font-semibold mt-2">Merge Requests</p>
                        <div class="animate-in mt-8 grid grid-cols-2 gap-6 max-w-md">
                            <div class="bg-white/10 backdrop-blur rounded-xl p-4">
                                <div class="text-4xl font-bold text-white count-up" :data-target="totalReviewedMRs">
                                    0
                                </div>
                                <p class="text-white/70">Reviews given</p>
                            </div>
                            <div class="bg-white/10 backdrop-blur rounded-xl p-4">
                                <div class="text-4xl font-bold text-white count-up" :data-target="uniqueProjects">
                                    0
                                </div>
                                <p class="text-white/70">Projects</p>
                            </div>
                        </div>
                    </div>
                </div>
            </SwiperSlide>

            <!-- Slide 3: Lines of Code -->
            <SwiperSlide>
                <div
                    :data-slide-index="2"
                    class="h-full w-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-green-500 via-emerald-500 to-teal-500"
                >
                    <div class="text-center">
                        <!-- Code brackets icon -->
                        <svg
                            class="animate-in w-16 h-16 md:w-20 md:h-20 mx-auto mb-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="white"
                            stroke-width="2"
                        >
                            <polyline points="16 18 22 12 16 6" stroke-linecap="round" stroke-linejoin="round" />
                            <polyline points="8 6 2 12 8 18" stroke-linecap="round" stroke-linejoin="round" />
                        </svg>
                        <p class="animate-in text-white/80 text-xl mb-4">Your fingers typed</p>

                        <!-- Green lines visual -->
                        <div class="animate-in flex items-center justify-center gap-4 mb-3">
                            <div class="flex flex-col gap-1">
                                <div class="h-2 bg-green-300 rounded-full" style="width: 120px"></div>
                                <div class="h-2 bg-green-300 rounded-full" style="width: 140px"></div>
                                <div class="h-2 bg-green-300 rounded-full" style="width: 100px"></div>
                                <div class="h-2 bg-green-300 rounded-full" style="width: 130px"></div>
                            </div>
                            <div>
                                <span class="text-green-200 text-xl font-bold">+</span>
                                <span
                                    class="text-6xl md:text-7xl font-black text-white count-up"
                                    :data-target="totalLinesAdded"
                                    >0</span
                                >
                            </div>
                        </div>
                        <p class="animate-in text-2xl text-white/90 mt-2">lines added</p>

                        <!-- Red lines visual -->
                        <div class="animate-in mt-6 flex items-center justify-center gap-4 mb-3">
                            <div>
                                <span class="text-red-300 text-xl font-bold">-</span>
                                <span
                                    class="text-5xl md:text-6xl font-bold text-white/80 count-up"
                                    :data-target="totalLinesDeleted"
                                    >0</span
                                >
                            </div>
                            <div class="flex flex-col gap-1">
                                <div class="h-2 bg-red-300 rounded-full" style="width: 90px"></div>
                                <div class="h-2 bg-red-300 rounded-full" style="width: 110px"></div>
                                <div class="h-2 bg-red-300 rounded-full" style="width: 80px"></div>
                            </div>
                        </div>
                        <p class="animate-in text-xl text-white/70 mt-2">lines deleted</p>
                        <p class="animate-in mt-8 text-white/60 text-lg">
                            Net impact:
                            <span class="font-bold text-white">{{
                                formatNumber(totalLinesAdded - totalLinesDeleted)
                            }}</span>
                            lines
                        </p>
                    </div>
                </div>
            </SwiperSlide>

            <!-- Slide 4: Active Days -->
            <SwiperSlide>
                <div
                    :data-slide-index="3"
                    class="h-full w-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-amber-500 via-orange-500 to-red-500"
                >
                    <div class="text-center">
                        <!-- Calendar icon -->
                        <svg
                            class="animate-in w-16 h-16 md:w-20 md:h-20 mx-auto mb-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="white"
                            stroke-width="2"
                        >
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                            <line x1="16" y1="2" x2="16" y2="6" />
                            <line x1="8" y1="2" x2="8" y2="6" />
                            <line x1="3" y1="10" x2="21" y2="10" />
                            <rect x="7" y="14" width="2" height="2" fill="white" />
                            <rect x="11" y="14" width="2" height="2" fill="white" />
                            <rect x="15" y="14" width="2" height="2" fill="white" />
                        </svg>
                        <p class="animate-in text-white/80 text-xl mb-4">You were active on</p>
                        <div
                            class="animate-in text-8xl md:text-9xl font-black text-white count-up"
                            :data-target="activeDays"
                        >
                            0
                        </div>
                        <p class="animate-in text-3xl text-white/90 font-semibold mt-2">days this year</p>
                        <p class="animate-in mt-6 text-white/70 text-xl">
                            That's {{ activeDaysPercent }}% of the year!
                        </p>
                        <div class="animate-in mt-8 w-full max-w-md h-4 bg-white/20 rounded-full overflow-hidden">
                            <div
                                class="h-full bg-white rounded-full transition-all duration-1000"
                                :style="{ width: `${activeDaysPercent}%` }"
                            />
                        </div>
                    </div>
                </div>
            </SwiperSlide>

            <!-- Slide 5: Busiest Month -->
            <SwiperSlide>
                <div
                    :data-slide-index="4"
                    class="h-full w-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-violet-600 via-purple-500 to-fuchsia-500"
                >
                    <div class="text-center">
                        <!-- Rocket icon -->
                        <svg
                            class="animate-in w-16 h-16 md:w-20 md:h-20 mx-auto mb-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="white"
                            stroke-width="2"
                        >
                            <path
                                d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"
                            />
                            <path
                                d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"
                            />
                            <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
                            <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
                        </svg>
                        <p class="animate-in text-white/80 text-xl mb-4">Your busiest month was</p>
                        <div class="animate-in text-5xl md:text-6xl font-black text-white">
                            {{ busiestMonth.month }}
                        </div>
                        <div class="animate-in mt-6 bg-white/10 backdrop-blur rounded-xl p-6 inline-block">
                            <div class="text-6xl font-bold text-white count-up" :data-target="busiestMonth.count">
                                0
                            </div>
                            <p class="text-white/70 mt-2">merge requests shipped</p>
                        </div>
                        <p class="animate-in mt-8 text-white/60 text-lg">🔥 You were on fire!</p>
                    </div>
                </div>
            </SwiperSlide>

            <!-- Slide 6: Collaborators -->
            <SwiperSlide>
                <div
                    :data-slide-index="5"
                    class="h-full w-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-rose-500 via-pink-500 to-purple-500"
                >
                    <div class="text-center">
                        <!-- People/team icon -->
                        <svg
                            class="animate-in w-16 h-16 md:w-20 md:h-20 mx-auto mb-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="white"
                            stroke-width="2"
                        >
                            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                            <circle cx="9" cy="7" r="4" />
                            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                        </svg>
                        <p class="animate-in text-white/80 text-xl mb-4">You collaborated with</p>
                        <div
                            class="animate-in text-8xl md:text-9xl font-black text-white count-up"
                            :data-target="uniqueCollaborators"
                        >
                            0
                        </div>
                        <p class="animate-in text-3xl text-white/90 font-semibold mt-2">amazing developers</p>
                        <p class="animate-in mt-8 text-white/60 text-lg">
                            Through code reviews, commits, and teamwork! 🤝
                        </p>
                    </div>
                </div>
            </SwiperSlide>

            <!-- Slide 7: Top Project -->
            <SwiperSlide>
                <div
                    :data-slide-index="6"
                    class="h-full w-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-cyan-500 via-blue-500 to-indigo-500"
                >
                    <div class="text-center">
                        <!-- Folder/project icon -->
                        <svg
                            class="animate-in w-16 h-16 md:w-20 md:h-20 mx-auto mb-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="white"
                            stroke-width="2"
                        >
                            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                            <circle cx="12" cy="13" r="2" fill="white" />
                        </svg>
                        <p class="animate-in text-white/80 text-xl mb-4">Your #1 project was</p>
                        <div class="animate-in text-4xl md:text-5xl font-black text-white break-words max-w-lg">
                            {{ mostActiveProject[0] }}
                        </div>
                        <div class="animate-in mt-8 bg-white/10 backdrop-blur rounded-xl p-6 inline-block">
                            <div class="text-6xl font-bold text-white count-up" :data-target="mostActiveProject[1]">
                                0
                            </div>
                            <p class="text-white/70 mt-2">merge requests</p>
                        </div>
                    </div>
                </div>
            </SwiperSlide>

            <!-- Slide 8: Languages -->
            <SwiperSlide>
                <div
                    :data-slide-index="7"
                    class="h-full w-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-lime-500 via-green-500 to-emerald-500"
                >
                    <div class="text-center">
                        <!-- Terminal/code icon -->
                        <svg
                            class="animate-in w-16 h-16 md:w-20 md:h-20 mx-auto mb-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="white"
                            stroke-width="2"
                        >
                            <rect x="2" y="3" width="20" height="18" rx="2" />
                            <line x1="7" y1="8" x2="7" y2="8" />
                            <line x1="7" y1="12" x2="7" y2="12" />
                            <polyline points="9 16 13 16" stroke-linecap="round" />
                        </svg>
                        <p class="animate-in text-white/80 text-xl mb-6">Your top languages</p>
                        <div class="animate-in grid grid-cols-2 md:grid-cols-3 gap-4 max-w-3xl w-full px-4">
                            <div
                                v-for="(lang, idx) in topLanguages"
                                :key="lang[0]"
                                class="bg-white/10 backdrop-blur rounded-xl p-4 flex flex-col items-center justify-center text-center"
                            >
                                <span class="text-2xl font-black text-white/50 mb-1">#{{ idx + 1 }}</span>
                                <p class="text-white font-bold text-lg mb-1">
                                    {{ extensionToLanguage[lang[0]] || lang[0] }}
                                </p>
                                <p class="text-white/60 text-sm">{{ lang[1] }} files</p>
                            </div>
                        </div>
                    </div>
                </div>
            </SwiperSlide>

            <!-- Slide 9: Code Reviews -->
            <SwiperSlide>
                <div
                    :data-slide-index="8"
                    class="h-full w-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-fuchsia-500 via-pink-500 to-rose-500"
                >
                    <div class="text-center">
                        <!-- Magnifying glass/search icon -->
                        <svg
                            class="animate-in w-16 h-16 md:w-20 md:h-20 mx-auto mb-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="white"
                            stroke-width="2"
                        >
                            <circle cx="11" cy="11" r="8" />
                            <path d="m21 21-4.35-4.35" />
                            <line x1="9" y1="11" x2="13" y2="11" />
                        </svg>
                        <p class="animate-in text-white/80 text-xl mb-4">You reviewed</p>
                        <div
                            class="animate-in text-8xl md:text-9xl font-black text-white count-up"
                            :data-target="totalReviewedMRs"
                        >
                            0
                        </div>
                        <p class="animate-in text-3xl text-white/90 font-semibold mt-2">merge requests</p>
                        <div class="animate-in mt-8 bg-white/10 backdrop-blur rounded-xl p-6 inline-block">
                            <div class="text-4xl font-bold text-white count-up" :data-target="totalComments">0</div>
                            <p class="text-white/70 mt-2">comments left</p>
                        </div>
                        <p class="animate-in mt-6 text-white/60 text-lg">Helping teammates ship better code! 💪</p>
                    </div>
                </div>
            </SwiperSlide>

            <!-- Slide 10: Issues & Epics -->
            <SwiperSlide>
                <div
                    :data-slide-index="9"
                    class="h-full w-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500"
                >
                    <div class="text-center">
                        <!-- Checklist/task icon -->
                        <svg
                            class="animate-in w-16 h-16 md:w-20 md:h-20 mx-auto mb-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="white"
                            stroke-width="2"
                        >
                            <path d="M9 11l3 3L22 4" />
                            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                        </svg>
                        <p class="animate-in text-white/80 text-xl mb-6">Beyond code, you managed</p>
                        <div class="animate-in grid grid-cols-2 gap-6 max-w-md">
                            <div class="bg-white/10 backdrop-blur rounded-xl p-6">
                                <div
                                    class="text-5xl md:text-6xl font-bold text-white count-up"
                                    :data-target="totalIssues"
                                >
                                    0
                                </div>
                                <p class="text-white/70 mt-2">Issues</p>
                            </div>
                            <div class="bg-white/10 backdrop-blur rounded-xl p-6">
                                <div
                                    class="text-5xl md:text-6xl font-bold text-white count-up"
                                    :data-target="totalEpics"
                                >
                                    0
                                </div>
                                <p class="text-white/70 mt-2">Epics</p>
                            </div>
                        </div>
                        <p class="animate-in mt-8 text-white/60 text-lg">Planning and tracking the big picture! 🎯</p>
                    </div>
                </div>
            </SwiperSlide>

            <!-- Slide 11: Cycle Time -->
            <SwiperSlide>
                <div
                    :data-slide-index="10"
                    class="h-full w-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-teal-500 via-cyan-500 to-blue-500"
                >
                    <div class="text-center">
                        <!-- Clock/timer icon -->
                        <svg
                            class="animate-in w-16 h-16 md:w-20 md:h-20 mx-auto mb-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="white"
                            stroke-width="2"
                        >
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                        </svg>
                        <p class="animate-in text-white/80 text-xl mb-4">Your average MR cycle time</p>
                        <div
                            class="animate-in text-8xl md:text-9xl font-black text-white count-up"
                            :data-target="averageMRCycleTime"
                        >
                            0
                        </div>
                        <p class="animate-in text-3xl text-white/90 font-semibold mt-2">hours</p>
                        <p class="animate-in mt-6 text-white/70 text-lg">From opening to merging ⚡</p>
                        <p class="animate-in mt-4 text-white/50 text-sm">
                            (Based on {{ mrCycleTimes.length }} merged MRs)
                        </p>
                    </div>
                </div>
            </SwiperSlide>

            <!-- Slide 12: Personality -->
            <SwiperSlide>
                <div
                    :data-slide-index="11"
                    class="h-full w-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-orange-500 via-red-500 to-pink-500"
                >
                    <div class="text-center">
                        <!-- Sparkles decoration -->
                        <div class="animate-in flex justify-center gap-4 mb-6">
                            <svg class="w-8 h-8 md:w-10 md:h-10" viewBox="0 0 24 24" fill="white">
                                <path d="M12 0L14.59 8.41L23 11L14.59 13.59L12 22L9.41 13.59L1 11L9.41 8.41L12 0Z" />
                            </svg>
                            <svg class="w-12 h-12 md:w-16 md:h-16" viewBox="0 0 24 24" fill="white">
                                <path d="M12 0L14.59 8.41L23 11L14.59 13.59L12 22L9.41 13.59L1 11L9.41 8.41L12 0Z" />
                            </svg>
                            <svg class="w-8 h-8 md:w-10 md:h-10" viewBox="0 0 24 24" fill="white">
                                <path d="M12 0L14.59 8.41L23 11L14.59 13.59L12 22L9.41 13.59L1 11L9.41 8.41L12 0Z" />
                            </svg>
                        </div>
                        <p class="animate-in text-white/80 text-xl mb-4">Your code personality is</p>
                        <div class="animate-in text-8xl mb-4">{{ codePersonality.emoji }}</div>
                        <div class="animate-in text-5xl md:text-6xl font-black text-white">
                            {{ codePersonality.title }}
                        </div>
                        <p class="animate-in mt-6 text-white/80 text-xl max-w-md">
                            {{ codePersonality.desc }}
                        </p>
                    </div>
                </div>
            </SwiperSlide>

            <!-- Slide 13: Outro -->
            <SwiperSlide>
                <div
                    :data-slide-index="12"
                    class="h-full w-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-purple-600 via-pink-500 to-orange-400"
                >
                    <div class="text-center">
                        <!-- Trophy/achievement icon -->
                        <svg
                            class="animate-in w-20 h-20 md:w-24 md:h-24 mx-auto mb-2"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="white"
                            stroke-width="2"
                        >
                            <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                            <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                            <path d="M4 22h16" />
                            <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                            <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                            <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
                        </svg>
                        <div class="animate-in text-6xl mb-4">🎉</div>
                        <h2 class="animate-in text-4xl md:text-5xl font-black text-white mb-4">What a year!</h2>
                        <p class="animate-in text-xl text-white/80 max-w-md">
                            Thanks for being an amazing contributor. Here's to an even more impactful
                            {{ parseInt(gitlabYear) + 1 }}!
                        </p>
                        <div class="animate-in mt-8 flex flex-col gap-4 items-center justify-center">
                            <a
                                href="./overview"
                                class="inline-block px-8 py-4 bg-white text-purple-600 rounded-full font-bold text-lg hover:scale-105 transition-transform"
                            >
                                Explore Full Dashboard →
                            </a>
                            <a
                                :href="linkedInShareUrl"
                                target="_blank"
                                rel="noopener"
                                class="inline-flex items-center gap-2 px-6 py-3 bg-[#0A66C2] text-white rounded-full font-semibold hover:scale-105 transition-transform"
                            >
                                <svg class="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                                    <path
                                        d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"
                                    />
                                </svg>
                                Share on LinkedIn
                            </a>
                        </div>
                        <p class="animate-in mt-8 text-white/50 text-sm">
                            GitLab Wrapped {{ gitlabYear }} • @{{ userInfo.username }}
                        </p>
                    </div>
                </div>
            </SwiperSlide>
        </Swiper>

        <!-- Tap zones for mobile -->
        <div class="absolute inset-0 z-20 flex pointer-events-none">
            <div class="w-1/3 h-full pointer-events-auto" @click="prevSlide" />
            <div class="w-1/3 h-full" />
            <div class="w-1/3 h-full pointer-events-auto" @click="nextSlide" />
        </div>
    </div>
</template>

<style scoped>
.wrapped-container {
    touch-action: pan-y;
    user-select: none;
}

.fade-enter-active,
.fade-leave-active {
    transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
    opacity: 0;
}

:deep(.swiper) {
    width: 100%;
    height: 100%;
}

:deep(.swiper-slide) {
    overflow: hidden;
}

/* Floating Tanuki animation */
.tanuki-icon {
    animation: float 2.5s ease-in-out infinite;
    filter: drop-shadow(0 4px 12px rgba(255, 255, 255, 0.3));
}

@keyframes float {
    0%,
    100% {
        transform: translateY(0) rotate(0deg);
    }
    25% {
        transform: translateY(-6px) rotate(2deg);
    }
    75% {
        transform: translateY(-6px) rotate(-2deg);
    }
}
</style>
