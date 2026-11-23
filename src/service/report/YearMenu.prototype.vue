<script setup lang="ts">
// PROTOTYPE, throwaway, on prototype/year-menu only: where the year menu sits and how it shows the held years,
// against main as of the start screen menu (#566) and the year still open (#570). Phone through Storybook's viewport.
import { computed, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue';
import { yearUntil } from '~/shared/years';
import RebasedAvatar from '~/web/components/rebased/RebasedAvatar.vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import RebasedIcon from '~/web/components/rebased/RebasedIcon.vue';
import { pageHref } from '~/web/components/sitePages';
import { FIXTURE_YEAR, FIXTURES } from '~/web/index/figureFixtures';
import { runLevels } from '~/web/index/game/levelPlans';
import StartScreen from '~/web/index/StartScreen.vue';
import { storyLevels } from '~/web/index/storyLevels';
import SignInCard from '../index/SignInCard.vue';
import { AN_APPLICATION } from '../testing/stories';
import NoReportMessage from './NoReportMessage.vue';
import { HOLDINGS, type Holding, SUBJECT, theScene } from './YearMenu.fixtures.prototype';
import YearsHeld from './YearsHeld.vue';

export type Variant = 'today' | 'A' | 'B' | 'C' | 'D';
type Surface = 'home' | 'story' | 'dashboard' | 'notFound';

const props = defineProps<{
  variant: Variant;
  surface: Surface;
  held: Holding;
  year?: string;
  guide?: boolean;
}>();

const NAMES = {
  today: 'Today (main)',
  A: 'Chip: in the lockup and in the bar',
  B: 'Year select in the menu, years in the bar',
  C: 'One pill at the bottom, everywhere',
  D: 'A with years only, and your years on / as Year select',
} as const;

const fixture = FIXTURES.guardian;
const levels = runLevels(storyLevels(fixture.figures, { reader: fixture.subject, gitlabYear: FIXTURE_YEAR })).map(
  ({ story }) => story,
);

const BAR =
  'year-proto-glass gl-flex gl-items-center gl-gap-2 gl-p-2 gl-rounded-full gl-border-1 gl-border-subtle gl-shadow-lg';
const DIVIDER = 'gl-h-5 gl-w-px gl-bg-[var(--gl-border-color-default)]';
const LIST =
  'gl-min-w-15 gl-list-none gl-p-2 gl-m-0 gl-bg-dropdown gl-rounded-xl gl-shadow-lg gl-border-1 gl-border-dropdown';
const ITEM =
  'gl-flex gl-items-center gl-justify-between gl-gap-4 gl-whitespace-nowrap gl-px-4 gl-py-3 gl-rounded-lg gl-text-base gl-leading-20 gl-text-default hover:bg-(--gl-action-neutral-background-color-hover) gl-no-underline';
const ITEM_CURRENT = 'gl-font-bold bg-(--gl-button-selected-background-color-default)';

const holding = ref<Holding>(props.held);
const signedIn = ref(props.surface === 'home');
const page = ref<Surface>(props.surface);
const year = ref<string | undefined>(props.year);
const badLink = ref(false);
const playing = ref(false);
const paused = ref(false);
const chipOpen = ref(false);
const panelOpen = ref(true);

const years = computed(() => HOLDINGS[holding.value]);
const notFound = computed(() => page.value === 'notFound');
const pagePath = computed(() => (page.value === 'dashboard' ? 'dashboard' : ''));
const hrefOf = (held: string) => pageHref(`/${SUBJECT}/${held}`, notFound.value ? '' : pagePath.value);
const isCurrent = (held: string) => !notFound.value && held === year.value;
const currentLabel = computed(() => {
  const held = years.value.find((shown) => shown.year === year.value);
  return held ? labelOf(held) : (year.value ?? '');
});
const labelOf = (held: { year: string; gatheredAt: string }) => (props.variant === 'D' ? held.year : yearUntil(held));
const yearChoices = computed(() =>
  years.value.map((held) => ({ year: held.year, label: yearUntil(held), current: held.year === year.value })),
);
const chip = computed(() => props.variant === 'A' || props.variant === 'D');
const lone = computed(() => years.value.length === 1);
const showsChrome = computed(() => !playing.value || paused.value);

const reset = () => {
  holding.value = props.held;
  signedIn.value = props.surface === 'home';
  page.value = props.surface;
  year.value = props.year ?? HOLDINGS[props.held][0]?.year;
  badLink.value = props.surface === 'notFound' && props.year === undefined;
  playing.value = false;
  paused.value = false;
  chipOpen.value = false;
};

watch(() => [props.held, props.surface, props.year, props.variant], reset, { immediate: true });

watchEffect(() => {
  theScene.floor = props.variant !== 'today';
  theScene.held = holding.value;
});

const address = computed(() => {
  if (page.value === 'home') return '/ (signed in as the subject)';
  if (notFound.value) return badLink.value ? `/${SUBJECT}/2025/unknown-page` : `/${SUBJECT}/${year.value}`;
  const where = pageHref(`/${SUBJECT}/${year.value}`, pagePath.value);
  return playing.value ? `${where} (${paused.value ? 'level paused, menu open' : 'playing a level'})` : where;
});

const goTo = (to: string, at: Surface) => {
  chipOpen.value = false;
  playing.value = false;
  paused.value = false;
  badLink.value = false;
  year.value = to;
  page.value = years.value.some((held) => held.year === to) ? at : 'notFound';
  window.scrollTo(0, 0);
};

const ADDRESS = new RegExp(`^/${SUBJECT}/(\\d{4})(?:/(dashboard))?(?:#.*)?$`);

const intercept = (event: MouseEvent) => {
  const link = event.target instanceof Element ? event.target.closest('a') : null;
  const href = link?.getAttribute('href');
  if (!link || href === null || href === undefined) return;
  const matched = href.match(ADDRESS);
  if (matched?.[1]) {
    event.preventDefault();
    goTo(matched[1], matched[2] ? 'dashboard' : 'story');
  } else if (href.startsWith('#') || href.startsWith('/') || href.startsWith('http')) {
    event.preventDefault();
  }
};

const holdYears = (count: Holding) => {
  holding.value = count;
  if (!notFound.value && !years.value.some((held) => held.year === year.value)) year.value = years.value[0]?.year;
};

const openHome = () => {
  playing.value = false;
  paused.value = false;
  signedIn.value = true;
  page.value = 'home';
};

const openYearNotHeld = () => {
  signedIn.value = false;
  playing.value = false;
  badLink.value = false;
  year.value = '2024';
  page.value = 'notFound';
};

const openBadLink = () => {
  signedIn.value = false;
  playing.value = false;
  badLink.value = true;
  year.value = undefined;
  page.value = 'notFound';
};

const startPlaying = () => {
  playing.value = true;
  paused.value = false;
};

const onKey = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && playing.value && !paused.value) paused.value = true;
  if (event.key === 'Escape') chipOpen.value = false;
};

onMounted(() => document.addEventListener('keydown', onKey));
onBeforeUnmount(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="year-proto" @click.capture="intercept">
    <!-- ───────────── / signed in: the service index ───────────── -->
    <div v-if="page === 'home'" class="gl-relative gl-min-h-screen gl-bg-application-chrome">
      <SignInCard
        :key="`${variant}-${holding}`"
        :application="AN_APPLICATION"
        :offers-a-gather="false"
        :years-as-panel="variant === 'D'"
      />
    </div>

    <!-- ───────────── Story page ───────────── -->
    <div v-else-if="page === 'story'" class="year-proto-stage">
      <div v-if="playing" class="year-proto-level">
        <p>LEVEL 03 · CAMP</p>
        <p class="gl-opacity-60">the runner is running</p>
        <RebasedButton category="tertiary" size="small" class="year-proto-hud" @click="paused = true">
          Menu <kbd>Esc</kbd>
        </RebasedButton>
      </div>

      <StartScreen
        v-if="!playing || paused"
        :key="`${year}-${paused}`"
        :levels="levels"
        :dashboard-href="pageHref(`/${SUBJECT}/${year}`, 'dashboard')"
        :year="year ?? ''"
        :username="SUBJECT"
        :finished="false"
        :invitation="signedIn ? undefined : { href: '#play-your-own' }"
        :from-level="paused"
        :year-choices="variant === 'B' ? yearChoices : undefined"
        @play="startPlaying"
        @level="startPlaying"
        @resume="paused = false"
        @card="() => {}"
        @year="(chosen: string) => goTo(chosen, 'story')"
      >
        <template v-if="chip" #year>
          <span class="year-proto-gname">
            <span v-if="lone">Rebased {{ currentLabel }}</span>
            <span v-else class="gl-relative">
              <button
                type="button"
                class="year-proto-gname-chip"
                :aria-expanded="chipOpen"
                aria-haspopup="true"
                @click="chipOpen = !chipOpen"
              >
                Rebased {{ currentLabel }} <RebasedIcon name="chevron-down" :size="12" />
              </button>
              <ul v-if="chipOpen" aria-label="Years held" :class="[LIST, 'year-proto-under gl-dark']">
                <li v-for="held in years" :key="held.year">
                  <a
                    :href="hrefOf(held.year)"
                    :aria-current="isCurrent(held.year) ? 'page' : undefined"
                    :class="[ITEM, isCurrent(held.year) && ITEM_CURRENT]"
                    >{{
                      labelOf(held)
                    }}</a
                  >
                </li>
              </ul>
            </span>
          </span>
        </template>
      </StartScreen>

      <!-- PageShell's bleed controls: the year switcher (today) and the viewer menu -->
      <div v-if="showsChrome" class="year-proto-bleed">
        <YearsHeld v-if="variant === 'today'" :subject="SUBJECT" :year="year" :years="years" page="" />
        <span v-else />
        <RebasedButton v-if="signedIn" category="tertiary" aria-label="Signed in as @rebased-demo">
          <RebasedAvatar entity-name="Rebased Demo" :size="32" /> Rebased Demo <RebasedIcon name="chevron-down" />
        </RebasedButton>
        <RebasedButton v-else variant="confirm">Sign in with GitLab</RebasedButton>
      </div>
    </div>

    <!-- ───────────── Dashboard ───────────── -->
    <div v-else-if="page === 'dashboard'" class="year-proto-dashboard gl-bg-default">
      <nav aria-label="Main" :class="[BAR, 'year-proto-bar']">
        <RebasedButton
          :href="hrefOf(year ?? '').replace('/dashboard', '')"
          size="circle"
          category="tertiary"
          icon="home"
          aria-label="Rebased story"
        />
        <RebasedButton
          :href="hrefOf(year ?? '')"
          size="circle"
          category="tertiary"
          icon="dashboard"
          selected
          aria-label="Dashboard"
        />
        <RebasedButton size="circle" category="tertiary" icon="moon" aria-label="Switch to dark mode" />
        <RebasedButton href="#profile" size="circle" category="tertiary" aria-label="Rebased Demo on GitLab">
          <template #icon><RebasedAvatar entity-name="Rebased Demo" :size="32" /></template>
        </RebasedButton>

        <template v-if="chip">
          <span :class="DIVIDER" />
          <span v-if="lone" class="gl-px-3 gl-font-semibold">{{ currentLabel }}</span>
          <span v-else class="gl-relative">
            <RebasedButton
              category="tertiary"
              class="year-proto-round"
              :aria-expanded="chipOpen"
              aria-haspopup="true"
              @click="chipOpen = !chipOpen"
            >
              {{ currentLabel }} <RebasedIcon name="chevron-down" />
            </RebasedButton>
            <ul v-if="chipOpen" aria-label="Years held" :class="[LIST, 'year-proto-popover']">
              <li v-for="held in years" :key="held.year">
                <a
                  :href="hrefOf(held.year)"
                  :aria-current="isCurrent(held.year) ? 'page' : undefined"
                  :class="[ITEM, isCurrent(held.year) && ITEM_CURRENT]"
                  >{{
                    labelOf(held)
                  }}</a
                >
              </li>
            </ul>
          </span>
        </template>

        <template v-if="variant === 'B'">
          <span :class="DIVIDER" />
          <span v-if="lone" class="gl-px-3 gl-font-semibold">{{ currentLabel }}</span>
          <template v-else>
            <RebasedButton
              v-for="held in years"
              :key="held.year"
              :href="hrefOf(held.year)"
              category="tertiary"
              class="year-proto-round"
              :selected="isCurrent(held.year)"
              :aria-current="isCurrent(held.year) ? 'page' : undefined"
            >
              {{ labelOf(held) }}
            </RebasedButton>
          </template>
        </template>
      </nav>

      <main class="gl-mx-auto gl-w-full gl-max-w-[96rem] gl-px-5 gl-pt-11 gl-pb-12">
        <div class="gl-flex gl-flex-wrap gl-items-center gl-justify-between gl-gap-3 gl-pt-3">
          <YearsHeld v-if="variant === 'today'" :subject="SUBJECT" :year="year" :years="years" page="dashboard" />
          <span v-else />
          <RebasedButton v-if="signedIn" category="tertiary" aria-label="Signed in as @rebased-demo">
            <RebasedAvatar entity-name="Rebased Demo" :size="32" /> Rebased Demo <RebasedIcon name="chevron-down" />
          </RebasedButton>
          <RebasedButton v-else variant="confirm">Sign in with GitLab</RebasedButton>
        </div>
        <h2 class="gl-heading-display gl-mt-6">Your year <span class="gl-text-brand-orange-02p">at a glance</span></h2>
        <div
          v-for="card in 8"
          :key="card"
          class="gl-mt-5 gl-h-13 gl-rounded-lg gl-border-1 gl-border-default gl-bg-subtle"
        />
      </main>
    </div>

    <!-- ───────────── 404 ───────────── -->
    <div
      v-else
      class="gl-grid gl-min-h-screen gl-place-items-center gl-bg-application-chrome gl-p-6 gl-text-center gl-text-base gl-leading-20 gl-text-default"
    >
      <main>
        <NoReportMessage
          v-if="variant === 'today'"
          :subject="SUBJECT"
          :year="badLink ? undefined : year"
          :years="years"
        />
        <template v-else>
          <h1 class="gl-text-700-fixed gl-leading-32 gl-font-bold">Nothing here yet</h1>
          <p class="gl-mt-3">
            <template v-if="badLink">There is no such page for <strong>@{{ SUBJECT }}</strong>.</template>
            <template v-else>There is no GitLab Rebased {{ year }} for <strong>@{{ SUBJECT }}</strong>.</template>
          </p>
          <div class="gl-mt-5 gl-flex gl-justify-center">
            <ul v-if="chip || variant === 'B'" aria-label="Years held" :class="LIST">
              <li v-for="held in years" :key="held.year">
                <a :href="hrefOf(held.year)" :class="ITEM">{{ labelOf(held) }}</a>
              </li>
            </ul>
            <nav v-else aria-label="Years held" :class="BAR">
              <RebasedButton
                v-for="held in years"
                :key="held.year"
                :href="hrefOf(held.year)"
                category="tertiary"
                class="year-proto-round"
              >
                {{ labelOf(held) }}
              </RebasedButton>
            </nav>
          </div>
        </template>
      </main>
    </div>

    <!-- C: one pill at the bottom of the story page and the dashboard -->
    <nav
      v-if="variant === 'C' && page !== 'notFound' && showsChrome"
      aria-label="Years held"
      :class="[BAR, 'year-proto-bottom']"
    >
      <span v-if="lone" class="gl-px-3 gl-font-semibold">{{ currentLabel }}</span>
      <template v-else>
        <RebasedButton
          v-for="held in years"
          :key="held.year"
          :href="hrefOf(held.year)"
          category="tertiary"
          class="year-proto-round"
          :selected="isCurrent(held.year)"
          :aria-current="isCurrent(held.year) ? 'page' : undefined"
        >
          {{ labelOf(held) }}
        </RebasedButton>
      </template>
    </nav>

    <!-- ───────────── Prototype panel: not part of any design ───────────── -->
    <aside class="year-proto-panel" :class="{ closed: !panelOpen }">
      <button v-if="!panelOpen" type="button" class="year-proto-tool year-proto-tool-on" aria-label="Prototype ▴" title="Prototype panel" @click="panelOpen = true">
        ▴
      </button>
      <template v-else>
        <div class="gl-flex gl-items-center gl-gap-3">
          <strong class="year-proto-orange">{{ variant === 'today' ? 'TODAY' : `PROTOTYPE ${variant}` }}</strong>
          <span class="gl-opacity-80">{{ NAMES[variant] }}</span>
          <button type="button" class="year-proto-tool gl-ml-auto" @click="panelOpen = false">Hide ▾</button>
        </div>
        <code class="year-proto-address">{{ address }}</code>
        <div class="gl-flex gl-flex-wrap gl-items-center gl-gap-2">
          <span class="gl-opacity-70">Years held</span>
          <button
            v-for="count in [1, 2, 3] as const"
            :key="count"
            type="button"
            :class="['year-proto-tool', { 'year-proto-tool-on': holding === count }]"
            @click="holdYears(count)"
          >
            {{ count }}
          </button>
          <span class="gl-ml-2 gl-opacity-70">Subject opens</span>
          <button
            type="button"
            :class="['year-proto-tool', { 'year-proto-tool-on': page === 'home' }]"
            @click="openHome"
          >
            /
          </button>
          <span class="gl-ml-2 gl-opacity-70">Visitor opens</span>
          <button type="button" class="year-proto-tool" @click="openYearNotHeld">a link to 2024</button>
          <button type="button" class="year-proto-tool" @click="openBadLink">a bad link</button>
          <button type="button" class="year-proto-tool" @click="reset">Reset</button>
        </div>
        <ol v-if="guide" class="year-proto-steps">
          <li><b>Look.</b> Which year is this, and can you tell another is held?</li>
          <li>
            <b>Switch to 2025</b>
            <template v-if="variant === 'today'"> with the year buttons, top left.</template>
            <template v-else-if="variant === 'A'">: click “Rebased 2026 · until Sep 1 ⌄” top left, then 2025.</template>
            <template v-else-if="variant === 'D'">: click “Rebased 2026 ⌄” top left, then 2025.</template>
            <template v-else-if="variant === 'B'">: Year select in the menu, then 2025.</template>
            <template v-else>: tap 2025 in the pill at the bottom.</template>
          </li>
          <li><b>Start</b>, then <b>Menu</b> (or Esc) in the level. Can you still reach the years?</li>
          <li><b>Continue</b>, Esc again, then <b>Dashboard</b> in the menu.</li>
          <li><b>Switch back to 2026</b> on the dashboard. You stay on the dashboard.</li>
          <li><b>Years held 1</b>, then <b>3</b>: one year, and the widest case.</li>
          <li><b>A link to 2024</b>, then click a year. Then <b>a bad link</b>.</li>
          <li><b>Subject opens /</b>: you, signed in. The year to gather, Gather again, your years. Open one.</li>
          <li>Phone: Storybook’s viewport toolbar → <b>Phone 375</b>, and walk it again.</li>
        </ol>
      </template>
    </aside>
  </div>
</template>

<style scoped>
.year-proto {
  min-height: 100dvh;
}

.year-proto-stage {
  position: relative;
  height: 100dvh;
  overflow: hidden;
  background: #0f0e13;
}

.year-proto-level {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: #f4f1ff;
  font-family: monospace;
  letter-spacing: 0.12em;
}

.year-proto-hud {
  position: absolute;
  top: 16px;
  right: 16px;
  color: #f4f1ff;
}

.year-proto-bleed {
  position: absolute;
  inset: 0 0 auto;
  z-index: 200;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  max-width: 96rem;
  margin: 0 auto;
  padding: 16px 16px 0;
  pointer-events: none;
}

.year-proto-bleed > * {
  pointer-events: auto;
}

.year-proto-gname {
  display: flex;
  align-items: center;
  height: 100%;
  margin-left: 14px;
  padding-left: 14px;
  border-left: 1px solid var(--fg3);
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  white-space: nowrap;
}

.year-proto-gname-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  margin: -4px -6px;
  border: 1px solid var(--fg3);
  background: rgba(15, 14, 19, 0.8);
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  cursor: pointer;
}

.year-proto-gname-chip:hover,
.year-proto-gname-chip[aria-expanded="true"] {
  border-color: var(--fg2);
}

.year-proto-under {
  position: absolute;
  top: calc(100% + 10px);
  left: -6px;
  z-index: 20;
  font-family: var(--gl-font-family, sans-serif);
  letter-spacing: normal;
}

.year-proto-dashboard {
  min-height: 100dvh;
}

.year-proto-bar {
  position: fixed;
  top: calc(var(--gl-spacing-scale-5) + env(safe-area-inset-top, 0px));
  left: 50%;
  z-index: 200;
  transform: translateX(-50%);
  max-width: calc(100vw - 16px);
}

.year-proto-popover {
  position: absolute;
  top: calc(100% + 10px);
  left: 50%;
  transform: translateX(-50%);
}

.year-proto-bottom {
  position: fixed;
  bottom: calc(var(--gl-spacing-scale-5) + env(safe-area-inset-bottom, 0px));
  left: 50%;
  z-index: 200;
  transform: translateX(-50%);
  max-width: calc(100vw - 16px);
}

.year-proto-glass {
  background-color: color-mix(in srgb, var(--gl-application-chrome-background-color) 70%, transparent);
  backdrop-filter: blur(20px) saturate(180%);
}

.year-proto-round {
  border-radius: 9999px;
}

.year-proto-panel {
  position: fixed;
  left: 8px;
  bottom: 8px;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: min(520px, calc(100vw - 16px));
  max-height: 60vh;
  overflow: auto;
  padding: 10px 12px;
  border: 2px solid #fc6d26;
  border-radius: 10px;
  background: #1f1e24;
  color: #fff;
  font:
    12px / 1.4 system-ui,
    sans-serif;
}

.year-proto-panel.closed {
  left: 4px;
  bottom: 4px;
  width: auto;
  padding: 2px;
  border-width: 1px;
}

.year-proto-address {
  padding: 4px 8px;
  border-radius: 4px;
  background: #000;
  font-family: monospace;
}

.year-proto-orange {
  color: #fc6d26;
}

.year-proto-tool {
  padding: 2px 10px;
  border: 1px solid #666;
  border-radius: 9999px;
  background: transparent;
  color: #fff;
  cursor: pointer;
}

.year-proto-tool:hover {
  background: #333;
}

.year-proto-tool-on,
.year-proto-tool-on:hover {
  border-color: #fc6d26;
  background: #fc6d26;
}

.year-proto-steps {
  margin: 0;
  padding-left: 18px;
  list-style: decimal;
}

.year-proto-steps li + li {
  margin-top: 2px;
}
</style>
