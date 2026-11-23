import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h, onMounted, onUnmounted, ref } from 'vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import { FIXTURES } from '~/web/index/figureFixtures';
import StoryRun from '~/web/index/StoryRun.vue';
import { DashboardHead } from '~/web/testing/dashboardHead';
import { aMockedService } from '../testing/journey';
import { A_VIEWER, AN_APPLICATION } from '../testing/stories';
import SignInCard from './SignInCard.vue';

const service = aMockedService();

const context = { reader: A_VIEWER, gitlabYear: '2026' };

const meta = {
  title: 'Full journey',
  globals: { theme: 'dark' },
  parameters: { layout: 'fullscreen', replies: service.replies },
  beforeEach: service.reset,
  render: () => ({
    setup: () => {
      const shown = ref<'sign-in' | 'story' | 'dashboard'>('sign-in');
      const signedIn = ref(0);

      const follow = (event: MouseEvent) => {
        const target = event.target instanceof Element ? event.target : undefined;
        const moving = !matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (moving && target?.closest(`a[href^="/${A_VIEWER.username}/"][data-loader-action]`)) return;
        if (target?.closest(`a[href^="/${A_VIEWER.username}/"]`)) {
          event.preventDefault();
          document.body.scrollTop = 0;
          shown.value = 'story';
        } else if (target?.closest('button')?.textContent?.trim() === 'Sign in with GitLab') {
          event.stopImmediatePropagation();
          service.signIn();
          signedIn.value += 1;
        }
      };

      const toTheDashboard = () => {
        document.body.scrollTop = 0;
        shown.value = 'dashboard';
      };

      // PROTOTYPE, not for main: the loader's Start leaves in beats, then lands on the run with its hash.
      const arrive = (at: string) => {
        history.replaceState(null, '', `${location.pathname}${location.search}${new URL(at, location.href).hash}`);
        document.body.scrollTop = 0;
        shown.value = 'story';
      };

      onMounted(() => {
        document.addEventListener('click', follow, true);
        (window as { prototypeGo?: (to: string) => void }).prototypeGo = arrive;
      });
      onUnmounted(() => {
        document.removeEventListener('click', follow, true);
        delete (window as { prototypeGo?: (to: string) => void }).prototypeGo;
        history.replaceState(null, '', `${location.pathname}${location.search}`);
      });

      return () => {
        if (shown.value === 'dashboard') return h(DashboardHead);
        if (shown.value === 'sign-in') return h(SignInCard, { key: signedIn.value, application: AN_APPLICATION });
        return [
          h(StoryRun, { figures: FIXTURES.guardian.figures, context }),
          h(
            'div',
            { class: 'gl-fixed gl-inset-x-0 gl-top-5 gl-z-200 gl-flex gl-justify-center' },
            h(RebasedButton, { icon: 'dashboard', onClick: toTheDashboard }, () => 'Dashboard'),
          ),
        ];
      };
    },
  }),
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const SignInToTheDashboard: Story = {};
