<script setup lang="ts">
// PROTOTYPE, throwaway, on prototype/year-menu only: where the year menu sits and how it shows the held years.
// A: a year chip in the action bar opening a menu. B: the held years as a segmented row in the bar.
// C: a pill of its own beside the bar. Each drawn on a desktop frame and a 375px phone frame, sharing one address.
import { computed, ref, watch } from 'vue';
import RebasedAvatar from '~/web/components/rebased/RebasedAvatar.vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import RebasedIcon from '~/web/components/rebased/RebasedIcon.vue';

type Variant = 'A' | 'B' | 'C';
type Surface = 'story' | 'dashboard' | 'notFound';

const props = defineProps<{
  variant: Variant;
  surface: Surface;
  years: readonly string[];
  year?: string;
  guide?: boolean;
}>();

const VARIANT_NAMES = { A: 'Chip in the bar', B: 'Years in the bar', C: 'Pill beside the bar' } as const;
const HELD = {
  1: ['2025'],
  2: ['2026', '2025'],
  3: ['2027', '2026', '2025'],
} as const;

const FRAMES = [
  { name: 'Desktop', width: 1024, height: 600, phone: false },
  { name: 'Phone 375', width: 375, height: 667, phone: true },
] as const;

const SUBJECT = 'rebased-demo';

const BAR = 'year-proto-glass gl-flex gl-items-center gl-gap-2 gl-p-2 gl-rounded-full gl-border-1 gl-border-subtle gl-shadow-lg';
const LONE = 'gl-px-3 gl-text-base gl-leading-20 gl-font-semibold gl-text-default';
const DIVIDER = 'gl-h-5 gl-w-px gl-bg-[var(--gl-border-color-default)]';
const LIST = 'gl-min-w-15 gl-list-none gl-p-2 gl-m-0 gl-bg-dropdown gl-rounded-xl gl-shadow-lg gl-border-1 gl-border-dropdown';
const POPOVER = `${LIST} gl-absolute gl-left-1/2 -gl-translate-x-1/2 gl-top-full gl-mt-3`;
const ITEM =
  'gl-flex gl-items-center gl-justify-between gl-gap-4 gl-px-4 gl-py-3 gl-rounded-lg gl-text-base gl-leading-20 gl-text-default hover:bg-(--gl-action-neutral-background-color-hover) gl-no-underline';
const TOOL = 'year-proto-tool';
const TOOL_ON = 'year-proto-tool-on';

const held = ref<readonly string[]>(props.years);
const page = ref<Surface>(props.surface);
const year = ref<string | undefined>(props.year);
const badLink = ref(false);
const inLevel = ref(false);
const open = ref<string>();

const reset = () => {
  held.value = props.years;
  page.value = props.surface;
  year.value = props.year;
  badLink.value = props.surface === 'notFound' && props.year === undefined;
  inLevel.value = false;
  open.value = undefined;
};

watch(() => [props.years, props.surface, props.year], reset, { immediate: true });

const notFound = computed(() => page.value === 'notFound');
const isCurrent = (shown: string) => !notFound.value && shown === year.value;

const address = computed(() => {
  if (notFound.value) return badLink.value ? `/${SUBJECT}/2025/unknown-page` : `/${SUBJECT}/${year.value}`;
  return `/${SUBJECT}/${year.value}${page.value === 'dashboard' ? '/dashboard' : ''}`;
});

const goToYear = (chosen: string) => {
  open.value = undefined;
  year.value = chosen;
  if (notFound.value) page.value = 'story';
};

const goToPage = (chosen: 'story' | 'dashboard') => {
  open.value = undefined;
  inLevel.value = false;
  page.value = chosen;
};

const holdYears = (count: 1 | 2 | 3) => {
  held.value = HELD[count];
  if (!notFound.value && !held.value.includes(year.value ?? '')) year.value = held.value[0];
};

const openYearNotHeld = () => {
  open.value = undefined;
  badLink.value = false;
  year.value = '2024';
  page.value = 'notFound';
};

const openBadLink = () => {
  open.value = undefined;
  badLink.value = true;
  year.value = undefined;
  page.value = 'notFound';
};

const toggle = (frame: string) => {
  open.value = open.value === frame ? undefined : frame;
};
</script>

<template>
  <div class="gl-min-h-screen gl-bg-subtle">
    <!-- Prototype controls: not part of any design -->
    <div class="year-proto-toolbar gl-sticky gl-top-0 gl-z-300 gl-flex gl-flex-wrap gl-items-center gl-gap-3 gl-px-5 gl-py-3 gl-text-sm">
      <strong class="year-proto-orange">PROTOTYPE {{ variant }} · {{ VARIANT_NAMES[variant] }}</strong>
      <code class="gl-rounded gl-bg-black gl-px-3 gl-py-1 gl-font-monospace">{{ address }}</code>
      <span class="gl-ml-3 gl-opacity-70">Years held:</span>
      <button
        v-for="count in [1, 2, 3] as const"
        :key="count"
        type="button"
        :class="[TOOL, held.length === count && TOOL_ON]"
        @click="holdYears(count)"
      >
        {{ count }}
      </button>
      <span class="gl-ml-3 gl-opacity-70">Visitor opens:</span>
      <button type="button" :class="TOOL" @click="openYearNotHeld">a link to 2024</button>
      <button type="button" :class="TOOL" @click="openBadLink">a bad link</button>
      <button
        type="button"
        :class="[TOOL, inLevel && TOOL_ON]"
        :disabled="page !== 'story'"
        @click="inLevel = !inLevel"
      >
        {{ inLevel ? 'Leave the level' : 'Play a level' }}
      </button>
      <button type="button" :class="[TOOL, 'gl-ml-auto']" @click="reset">Reset</button>
    </div>

    <details v-if="guide" open class="gl-mx-5 gl-mt-4 gl-max-w-[60rem] gl-rounded-lg gl-border-1 gl-border-default gl-bg-default gl-p-4 gl-text-sm gl-leading-20">
      <summary class="gl-cursor-pointer gl-font-bold">The journey: a visitor opens a shared link to @{{ SUBJECT }}’s 2025</summary>
      <ol class="year-proto-steps gl-mt-3 gl-mb-0 gl-flex gl-flex-col gl-gap-2 gl-pl-6">
        <li><strong>Look, don’t click.</strong> In both frames: can you tell which year this is, and that another is held?</li>
        <li>
          <strong>Switch to 2026.</strong>&nbsp;
          <template v-if="variant === 'A'">Click the <code>2025 ⌄</code> chip in the bar, then 2026 in the list.</template>
          <template v-else>Click <code>2026</code> {{ variant === 'B' ? 'in the bar' : 'in the pill' }}.</template>
          The address turns to <code>/{{ SUBJECT }}/2026</code>.
        </li>
        <li><strong>Open the dashboard</strong> with the gauge icon. Scroll the phone frame: the years stay with you.</li>
        <li><strong>Switch back to 2025</strong> from the dashboard. You stay on the dashboard.</li>
        <li><strong>Years held: 1.</strong> The subject holds only 2025: the bar shows just the year.</li>
        <li><strong>Years held: 3.</strong> Check the phone frame still fits.</li>
        <li><strong>Story page, Play a level.</strong> Bar and years hide together; Leave the level brings them back.</li>
        <li><strong>A link to 2024.</strong> The 404: one line, then the held years with none marked. Click one: you land on its story.</li>
        <li><strong>A bad link.</strong> “There is no such page”, then the same years.</li>
        <li>Then do the same in the other two variants, and say which you’d keep, or what you’d take from each.</li>
      </ol>
    </details>

    <div class="gl-flex gl-flex-wrap gl-items-start gl-gap-6 gl-p-5">
      <figure v-for="frame in FRAMES" :key="frame.name" class="gl-m-0">
        <figcaption class="gl-mb-2 gl-text-sm gl-leading-16 gl-text-subtle">{{ frame.name }}</figcaption>
        <div
          class="gl-relative gl-overflow-hidden gl-rounded-lg gl-border-1 gl-border-default gl-bg-default"
          :style="{ width: `${frame.width}px`, height: `${frame.height}px` }"
        >
          <!-- The page, which scrolls under the bar -->
          <div
            class="gl-absolute gl-inset-0 gl-overflow-auto"
            :class="{ 'year-proto-story': page === 'story', 'gl-bg-application-chrome': notFound }"
          >
            <template v-if="page === 'story'">
              <div v-if="!inLevel" class="gl-flex gl-justify-end gl-p-5">
                <RebasedButton variant="confirm">Sign in with GitLab</RebasedButton>
              </div>
              <div v-if="inLevel" class="gl-flex gl-h-full gl-flex-col gl-items-center gl-justify-center gl-gap-3 gl-font-monospace">
                <p class="gl-m-0 gl-tracking-widest">LEVEL 03 · CAMP</p>
                <p class="gl-m-0 gl-opacity-60">the runner is running</p>
              </div>
              <div v-else class="gl-flex gl-flex-col gl-items-center gl-gap-5 gl-pt-12 gl-font-monospace gl-text-center">
                <p class="gl-m-0 gl-text-size-h1 gl-font-bold gl-tracking-widest">GITLAB REBASED</p>
                <p class="gl-m-0 gl-text-base gl-opacity-70">@{{ SUBJECT }} · {{ year }}</p>
                <p class="gl-m-0 gl-mt-10 gl-text-sm gl-tracking-widest year-proto-blink">PRESS START</p>
              </div>
            </template>

            <div v-else-if="page === 'dashboard'" class="gl-px-5 gl-pt-11 gl-pb-10">
              <div class="gl-flex gl-justify-end gl-pt-3">
                <RebasedButton variant="confirm">Sign in with GitLab</RebasedButton>
              </div>
              <h2 class="gl-heading-display gl-mt-5">
                Your {{ year }} <span class="gl-text-brand-orange-02p">at a glance</span>
              </h2>
              <div
                v-for="card in 8"
                :key="card"
                class="gl-mt-5 gl-h-13 gl-rounded-lg gl-border-1 gl-border-default gl-bg-subtle"
              />
            </div>

            <div v-else class="gl-grid gl-h-full gl-place-items-center gl-p-6 gl-text-center">
              <div>
                <h1 class="gl-text-700-fixed gl-leading-32 gl-font-bold">Nothing here yet</h1>
                <p class="gl-mt-3">
                  <template v-if="badLink">There is no such page for <strong>@{{ SUBJECT }}</strong>.</template>
                  <template v-else>There is no GitLab Rebased {{ year }} for <strong>@{{ SUBJECT }}</strong>.</template>
                </p>

                <div class="gl-mt-5 gl-flex gl-justify-center">
                  <ul v-if="variant === 'A'" aria-label="Years held" :class="LIST">
                    <li v-for="shown in held" :key="shown">
                      <a href="#" :class="ITEM" @click.prevent="goToYear(shown)">{{ shown }}</a>
                    </li>
                  </ul>
                  <nav v-else aria-label="Years held" :class="variant === 'C' ? BAR : 'gl-flex gl-gap-2'">
                    <RebasedButton
                      v-for="shown in held"
                      :key="shown"
                      href="#"
                      category="tertiary"
                      class="year-proto-round"
                      @click.prevent="goToYear(shown)"
                    >
                      {{ shown }}
                    </RebasedButton>
                  </nav>
                </div>
              </div>
            </div>
          </div>

          <!-- The action bar, fixed over the page -->
          <div
            v-if="!notFound && !inLevel"
            class="gl-pointer-events-none gl-absolute gl-inset-x-0 gl-top-5 gl-z-200 gl-flex gl-justify-center gl-gap-2 gl-px-5 *:gl-pointer-events-auto"
            :class="variant === 'C' && frame.phone ? 'gl-flex-col gl-items-center' : 'gl-items-start'"
          >
            <nav aria-label="Main" :class="BAR">
              <RebasedButton
                href="#"
                size="circle"
                category="tertiary"
                icon="home"
                :selected="page === 'story'"
                aria-label="Rebased story"
                @click.prevent="goToPage('story')"
              />
              <RebasedButton
                href="#"
                size="circle"
                category="tertiary"
                icon="dashboard"
                :selected="page === 'dashboard'"
                aria-label="Dashboard"
                @click.prevent="goToPage('dashboard')"
              />
              <RebasedButton size="circle" category="tertiary" icon="moon" aria-label="Switch to dark mode" />
              <RebasedButton href="#" size="circle" category="tertiary" aria-label="Rebased Demo on GitLab" @click.prevent>
                <template #icon><RebasedAvatar entity-name="Rebased Demo" :size="32" /></template>
              </RebasedButton>

              <template v-if="variant === 'A'">
                <span :class="DIVIDER" />
                <span v-if="held.length === 1" :class="LONE">{{ held[0] }}</span>
                <div v-else class="gl-relative">
                  <RebasedButton
                    category="tertiary"
                    class="year-proto-round"
                    :aria-expanded="open === frame.name"
                    aria-haspopup="true"
                    @click="toggle(frame.name)"
                  >
                    {{ year }}
                    <RebasedIcon name="chevron-down" />
                  </RebasedButton>
                  <ul v-if="open === frame.name" aria-label="Years held" :class="POPOVER">
                    <li v-for="shown in held" :key="shown">
                      <a
                        href="#"
                        :aria-current="isCurrent(shown) ? 'page' : undefined"
                        :class="[ITEM, { 'gl-font-bold bg-(--gl-button-selected-background-color-default)': isCurrent(shown) }]"
                        @click.prevent="goToYear(shown)"
                      >
                        {{ shown }}
                      </a>
                    </li>
                  </ul>
                </div>
              </template>

              <template v-if="variant === 'B'">
                <span :class="DIVIDER" />
                <span v-if="held.length === 1" :class="LONE">{{ held[0] }}</span>
                <template v-else>
                  <RebasedButton
                    v-for="shown in held"
                    :key="shown"
                    href="#"
                    category="tertiary"
                    class="year-proto-round"
                    :selected="isCurrent(shown)"
                    :aria-current="isCurrent(shown) ? 'page' : undefined"
                    @click.prevent="goToYear(shown)"
                  >
                    {{ shown }}
                  </RebasedButton>
                </template>
              </template>
            </nav>

            <nav v-if="variant === 'C'" aria-label="Years held" :class="BAR">
              <span v-if="held.length === 1" :class="LONE">{{ held[0] }}</span>
              <template v-else>
                <RebasedButton
                  v-for="shown in held"
                  :key="shown"
                  href="#"
                  category="tertiary"
                  class="year-proto-round"
                  :selected="isCurrent(shown)"
                  :aria-current="isCurrent(shown) ? 'page' : undefined"
                  @click.prevent="goToYear(shown)"
                >
                  {{ shown }}
                </RebasedButton>
              </template>
            </nav>
          </div>
        </div>
      </figure>
    </div>
  </div>
</template>

<style scoped>
  .year-proto-toolbar {
    background: #1f1e24;
    color: #fff;
  }

  .year-proto-orange {
    color: #fc6d26;
  }

  .year-proto-tool {
    border: 1px solid #666;
    border-radius: 9999px;
    background: transparent;
    color: #fff;
    padding: 2px 10px;
    cursor: pointer;
  }

  .year-proto-tool:hover {
    background: #333;
  }

  .year-proto-tool:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .year-proto-tool-on,
  .year-proto-tool-on:hover {
    background: #fc6d26;
    border-color: #fc6d26;
  }

  .year-proto-steps {
    list-style: decimal;
  }

  .year-proto-glass {
    background-color: color-mix(in srgb, var(--gl-application-chrome-background-color) 70%, transparent);
    backdrop-filter: blur(20px) saturate(180%);
  }

  .year-proto-round {
    border-radius: 9999px;
  }

  .year-proto-story {
    background: #0f0e13;
    color: #f4f1ff;
  }

  .year-proto-blink {
    animation: year-proto-blink 1.2s steps(2) infinite;
  }

  @keyframes year-proto-blink {
    50% {
      opacity: 0;
    }
  }
</style>
