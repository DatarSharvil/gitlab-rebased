import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h, onMounted, onUnmounted, ref } from 'vue';
import { FIXTURES } from '~/web/index/frames/figureFixtures';
import ScrollStory from '~/web/index/ScrollStory.vue';
import { storyFrames } from '~/web/index/storyFrames';
import { aMockedService } from '../testing/journey';
import { A_VIEWER, AN_APPLICATION } from '../testing/stories';
import SignInCard from './SignInCard.vue';

const service = aMockedService();

const frames = storyFrames(FIXTURES.guardian.figures, { reader: A_VIEWER, gitlabYear: '2026' });

const meta = {
  title: 'Full journey',
  parameters: { layout: 'fullscreen', replies: service.replies },
  beforeEach: service.reset,
  render: () => ({
    setup: () => {
      const opened = ref(false);
      const signedIn = ref(0);

      const follow = (event: MouseEvent) => {
        const target = event.target instanceof Element ? event.target : undefined;
        if (target?.closest(`a[href^="/${A_VIEWER.username}/"]`)) {
          event.preventDefault();
          document.body.scrollTop = 0;
          opened.value = true;
        } else if (target?.closest('button')?.textContent?.trim() === 'Sign in with GitLab') {
          event.stopImmediatePropagation();
          service.signIn();
          signedIn.value += 1;
        }
      };

      onMounted(() => document.addEventListener('click', follow, true));
      onUnmounted(() => document.removeEventListener('click', follow, true));

      return () =>
        opened.value ? h(ScrollStory, { frames }) : h(SignInCard, { key: signedIn.value, application: AN_APPLICATION });
    },
  }),
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const SignInToTheStory: Story = {};
