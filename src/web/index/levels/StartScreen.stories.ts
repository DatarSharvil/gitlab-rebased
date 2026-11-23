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
          year: FIXTURE_YEAR,
          username: fixture.subject.username,
          finished: parameters.finished ?? false,
          invitation: parameters.invitation,
          fromLevel: parameters.fromLevel ?? false,
        }),
      ]);
  },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const FirstVisit: Story = { parameters: { fixture: FIXTURES.guardian } };
export const Finished: Story = { parameters: { fixture: FIXTURES.guardian, finished: true } };
export const Visitor: Story = { parameters: { fixture: FIXTURES.guardian, invitation: { href: '/' } } };
export const Minimum: Story = { parameters: { fixture: FIXTURES.minimum, finished: true } };
export const Maximum: Story = { parameters: { fixture: FIXTURES.maximum, invitation: { href: '/' } } };
export const Paused: Story = { parameters: { fixture: FIXTURES.guardian, finished: true, fromLevel: true } };
