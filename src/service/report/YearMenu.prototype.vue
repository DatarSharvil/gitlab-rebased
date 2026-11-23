<script setup lang="ts">
// PROTOTYPE, throwaway, on prototype/year-menu only: where the year menu sits and how it shows the held years.
// A: a year chip in the action bar opening a menu. B: the held years as a segmented row in the bar.
// C: a pill of its own beside the bar. Each drawn on a desktop frame and a 375px phone frame.
import { ref } from 'vue';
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
}>();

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

const hrefOf = (held: string) => `#/${SUBJECT}/${held}`;
const isCurrent = (held: string) => props.surface !== 'notFound' && held === props.year;

const open = ref<string>();
const toggle = (frame: string) => {
  open.value = open.value === frame ? undefined : frame;
};
</script>

<template>
  <div class="gl-flex gl-flex-wrap gl-items-start gl-gap-6 gl-p-5 gl-bg-subtle gl-min-h-screen">
    <figure v-for="frame in FRAMES" :key="frame.name" class="gl-m-0">
      <figcaption class="gl-mb-2 gl-text-sm gl-leading-16 gl-text-subtle">
        {{ variant }} · {{ frame.name }} · {{ years.length }} held
      </figcaption>
      <div
        class="gl-relative gl-overflow-hidden gl-rounded-lg gl-border-1 gl-border-default gl-bg-default"
        :style="{ width: `${frame.width}px`, height: `${frame.height}px` }"
      >
        <!-- The page, which scrolls under the bar -->
        <div
          class="gl-absolute gl-inset-0 gl-overflow-auto"
          :class="{ 'year-proto-story': surface === 'story', 'gl-bg-application-chrome': surface === 'notFound' }"
        >
          <template v-if="surface === 'story'">
            <div class="gl-flex gl-justify-end gl-p-5">
              <RebasedButton variant="confirm">Sign in with GitLab</RebasedButton>
            </div>
            <div class="gl-flex gl-flex-col gl-items-center gl-gap-5 gl-pt-12 gl-font-monospace gl-text-center">
              <p class="gl-m-0 gl-text-size-h1 gl-font-bold gl-tracking-widest">GITLAB REBASED</p>
              <p class="gl-m-0 gl-text-base gl-opacity-70">@{{ SUBJECT }}</p>
              <p class="gl-m-0 gl-mt-10 gl-text-sm gl-tracking-widest year-proto-blink">PRESS START</p>
            </div>
          </template>

          <div v-else-if="surface === 'dashboard'" class="gl-px-5 gl-pt-11 gl-pb-10">
            <div class="gl-flex gl-justify-end gl-pt-3">
              <RebasedButton variant="confirm">Sign in with GitLab</RebasedButton>
            </div>
            <h2 class="gl-heading-display gl-mt-5">Your year <span class="gl-text-brand-orange-02p">at a glance</span></h2>
            <div v-for="card in 6" :key="card" class="gl-mt-5 gl-h-13 gl-rounded-lg gl-border-1 gl-border-default gl-bg-subtle" />
          </div>

          <div v-else class="gl-grid gl-h-full gl-place-items-center gl-p-6 gl-text-center">
            <div>
              <h1 class="gl-text-700-fixed gl-leading-32 gl-font-bold">Nothing here yet</h1>
              <p class="gl-mt-3">
                <template v-if="year">There is no GitLab Rebased {{ year }} for <strong>@{{ SUBJECT }}</strong>.</template>
                <template v-else>There is no such page for <strong>@{{ SUBJECT }}</strong>.</template>
              </p>

              <div v-if="years.length > 0" class="gl-mt-5 gl-flex gl-justify-center">
                <ul v-if="variant === 'A'" aria-label="Years held" :class="LIST">
                  <li v-for="held in years" :key="held">
                    <a :href="hrefOf(held)" :class="ITEM">{{ held }}</a>
                  </li>
                </ul>
                <nav v-else-if="variant === 'B'" aria-label="Years held" class="gl-flex gl-gap-2">
                  <RebasedButton v-for="held in years" :key="held" :href="hrefOf(held)" category="tertiary" class="year-proto-round">
                    {{ held }}
                  </RebasedButton>
                </nav>
                <nav v-else aria-label="Years held" :class="BAR">
                  <RebasedButton v-for="held in years" :key="held" :href="hrefOf(held)" category="tertiary" class="year-proto-round">
                    {{ held }}
                  </RebasedButton>
                </nav>
              </div>
            </div>
          </div>
        </div>

        <!-- The action bar, fixed over the page -->
        <div
          v-if="surface !== 'notFound'"
          class="gl-pointer-events-none gl-absolute gl-inset-x-0 gl-top-5 gl-z-200 gl-flex gl-justify-center gl-gap-2 gl-px-5 *:gl-pointer-events-auto"
          :class="variant === 'C' && frame.phone ? 'gl-flex-col gl-items-center' : 'gl-items-start'"
        >
          <nav aria-label="Main" :class="BAR">
            <RebasedButton
              href="#"
              size="circle"
              category="tertiary"
              icon="home"
              :selected="surface === 'story'"
              aria-label="Rebased story"
            />
            <RebasedButton
              href="#"
              size="circle"
              category="tertiary"
              icon="dashboard"
              :selected="surface === 'dashboard'"
              aria-label="Dashboard"
            />
            <RebasedButton size="circle" category="tertiary" icon="moon" aria-label="Switch to dark mode" />
            <RebasedButton href="#" size="circle" category="tertiary" aria-label="Rebased Demo on GitLab">
              <template #icon><RebasedAvatar entity-name="Rebased Demo" :size="32" /></template>
            </RebasedButton>

            <template v-if="variant === 'A'">
              <span :class="DIVIDER" />
              <span v-if="years.length === 1" :class="LONE">{{ years[0] }}</span>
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
                  <li v-for="held in years" :key="held">
                    <a :href="hrefOf(held)" :aria-current="isCurrent(held) ? 'page' : undefined"
                      :class="[ITEM, { 'gl-font-bold bg-(--gl-button-selected-background-color-default)': isCurrent(held) }]"
                    >
                      {{ held }}
                    </a>
                  </li>
                </ul>
              </div>
            </template>

            <template v-if="variant === 'B'">
              <span :class="DIVIDER" />
              <span v-if="years.length === 1" :class="LONE">{{ years[0] }}</span>
              <template v-else>
                <RebasedButton
                  v-for="held in years"
                  :key="held"
                  :href="hrefOf(held)"
                  category="tertiary"
                  class="year-proto-round"
                  :selected="isCurrent(held)"
                  :aria-current="isCurrent(held) ? 'page' : undefined"
                >
                  {{ held }}
                </RebasedButton>
              </template>
            </template>
          </nav>

          <nav v-if="variant === 'C'" aria-label="Years held" :class="BAR">
            <span v-if="years.length === 1" :class="LONE">{{ years[0] }}</span>
            <template v-else>
              <RebasedButton
                v-for="held in years"
                :key="held"
                :href="hrefOf(held)"
                category="tertiary"
                class="year-proto-round"
                :selected="isCurrent(held)"
                :aria-current="isCurrent(held) ? 'page' : undefined"
              >
                {{ held }}
              </RebasedButton>
            </template>
          </nav>
        </div>
      </div>
    </figure>
  </div>
</template>

<style scoped>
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
