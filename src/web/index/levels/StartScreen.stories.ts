import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { FIXTURE_YEAR, FIXTURES, ROUTE_CASES, type StoryFixture } from '../figureFixtures';
import { runPlan } from '../runPlan';
import StartScreen from '../StartScreen.vue';

const meta = {
  title: 'Levels/Start screen',
  parameters: { layout: 'fullscreen' },
  render: (_args, { parameters }) => {
    const fixture: StoryFixture = parameters.fixture ?? FIXTURES.guardian;
    const context = { reader: fixture.subject, gitlabYear: FIXTURE_YEAR };
    const plan = runPlan(fixture.figures, context, parameters.journey);
    return () =>
      h('div', { style: 'position: relative; height: 100vh; background: #0f0e13' }, [
        h(StartScreen, {
          levels: plan.levels,
          dashboardHref: '/dashboard',
          year: FIXTURE_YEAR,
          username: fixture.subject.username,
          finished: parameters.finished ?? false,
          invitation: parameters.invitation,
          fromLevel: parameters.fromLevel ?? false,
          left: parameters.left ?? false,
          years: parameters.years,
          board: parameters.board,
          journey: plan.journey,
          journeys: plan.journeys,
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
export const LeftMidway: Story = { parameters: { fixture: FIXTURES.guardian, left: true } };
export const LevelSelect: Story = {
  parameters: { fixture: FIXTURES.guardian, finished: true },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Level select' }));
  },
};

const A_BOARD = { leaderboard: '/bug-run/leaderboard', send: undefined };

export const WithABoard: Story = { parameters: { fixture: FIXTURES.guardian, finished: true, board: A_BOARD } };
export const BugRunWithABoard: Story = {
  parameters: { fixture: FIXTURES.guardian, finished: true, board: A_BOARD },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Bug run' }));
  },
};

const HELD = [FIXTURE_YEAR, String(Number(FIXTURE_YEAR) - 1)].map((year) => ({ year, at: `#${year}` }));

export const YearsHeld: Story = { parameters: { fixture: FIXTURES.guardian, years: HELD } };
export const YearsHeldOpen: Story = {
  parameters: { fixture: FIXTURES.guardian, years: HELD },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: `Rebased ${FIXTURE_YEAR}` }));
  },
};
export const YearsHeldPaused: Story = {
  parameters: { fixture: FIXTURES.guardian, finished: true, fromLevel: true, years: HELD },
};
export const OneYearHeld: Story = { parameters: { fixture: FIXTURES.guardian, years: HELD.slice(0, 1) } };

const openOtherJourneys: Story['play'] = async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole('button', { name: 'Other journeys' }));
};

export const OtherJourneys: Story = { parameters: { fixture: ROUTE_CASES.halfAndHalf } };
export const OtherJourneysOpen: Story = { parameters: { fixture: ROUTE_CASES.halfAndHalf }, play: openOtherJourneys };
export const OtherJourneysFinished: Story = { parameters: { fixture: ROUTE_CASES.reviewer, finished: true } };
export const OnTheCollaborationRoute: Story = {
  parameters: { fixture: ROUTE_CASES.halfAndHalf, journey: 'collaboration' },
  play: openOtherJourneys,
};
export const OnTheCollaborationRouteLeftMidway: Story = {
  parameters: { fixture: ROUTE_CASES.halfAndHalf, journey: 'collaboration', left: true },
};
export const OtherJourneysHiddenWhilePaused: Story = {
  parameters: { fixture: ROUTE_CASES.halfAndHalf, finished: true, fromLevel: true },
};
export const PrivateYearSamples: Story = { parameters: { fixture: ROUTE_CASES.private } };
export const PrivateYearSamplesOpen: Story = { parameters: { fixture: ROUTE_CASES.private }, play: openOtherJourneys };
export const OnASampleYear: Story = {
  parameters: { fixture: ROUTE_CASES.private, journey: 'sample-code' },
  play: openOtherJourneys,
};
export const OnASampleYearPaused: Story = {
  parameters: { fixture: ROUTE_CASES.private, journey: 'sample-collaboration', fromLevel: true },
};
