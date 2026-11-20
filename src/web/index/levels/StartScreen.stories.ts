import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { FIXTURE_YEAR, FIXTURES, type StoryFixture } from '../figureFixtures';
import { runLevels } from '../game/levelPlans';
import StartScreen from '../StartScreen.vue';
import { storyLevels } from '../storyLevels';

const meta = {
  title: 'Levels/Start screen',
  parameters: { layout: 'fullscreen' },
  render: (_args, { parameters }) => {
    const fixture: StoryFixture = parameters.fixture ?? FIXTURES.guardian;
    const context = { reader: fixture.subject, gitlabYear: FIXTURE_YEAR };
    const levels = runLevels(storyLevels(fixture.figures, context)).map(({ story }) => story);
    return () =>
      h('div', { style: 'position: relative; height: 100vh; background: #0f0e13' }, [
        h(StartScreen, {
          levels,
          dashboardHref: '/dashboard',
          whoseYear: `@${fixture.subject.username}'s ${FIXTURE_YEAR}`,
          invitation: parameters.invitation,
        }),
      ]);
  },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const Owner: Story = { parameters: { fixture: FIXTURES.guardian } };
export const Visitor: Story = { parameters: { fixture: FIXTURES.guardian, invitation: { href: '/' } } };
export const Minimum: Story = { parameters: { fixture: FIXTURES.minimum } };
export const Maximum: Story = { parameters: { fixture: FIXTURES.maximum, invitation: { href: '/' } } };
