import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { AWARDS, ON_GITLAB_COM, SELF_MANAGED } from '../../figures/achievementFixtures';
import EndScreen from '../EndScreen.vue';
import {
  COLLABORATION_CASES,
  EDGE_CASES,
  FIXTURE_YEAR,
  FIXTURES,
  linesWithheld,
  ROUTE_CASES,
  type StoryFixture,
  withAwards,
} from '../figureFixtures';
import { runPlan } from '../runPlan';

interface EndArgs {
  got: number;
}

const meta = {
  title: 'Levels/End screen',
  parameters: { layout: 'fullscreen' },
  argTypes: { got: { control: { type: 'range', min: 0, max: 8, step: 1 } } },
  args: { got: 5 },
  render: (args, { parameters }) => {
    const fixture: StoryFixture = parameters.fixture ?? FIXTURES.guardian;
    const plan = runPlan(fixture.figures, { reader: fixture.subject, gitlabYear: FIXTURE_YEAR }, parameters.journey);
    return () =>
      h('div', { style: 'position: relative; height: 100vh' }, [
        h(EndScreen, {
          figures: plan.figures,
          plan,
          username: fixture.subject.username,
          year: FIXTURE_YEAR,
          got: args.got,
          collectibles: parameters.collectibles,
          levels: parameters.levels ?? 13,
          played: parameters.played,
          invitation: parameters.invitation,
          profileHref: fixture.subject.webUrl,
        }),
      ]);
  },
} satisfies Meta<EndArgs>;

export default meta;

type Story = StoryObj<typeof meta>;

const ending = (fixture: StoryFixture): Story => ({ parameters: { fixture } });

export const Guardian: Story = ending(FIXTURES.guardian);
export const Mentor: Story = ending(FIXTURES.mentor);
export const Engine: Story = ending(FIXTURES.engine);
export const Pioneer: Story = ending(FIXTURES.pioneer);
export const Refactorer: Story = ending(FIXTURES.refactorer);
export const Artisan: Story = ending(FIXTURES.artisan);
export const Minimum: Story = ending(FIXTURES.minimum);
export const Maximum: Story = ending(FIXTURES.maximum);
export const ArchetypeWithheld: Story = ending(linesWithheld(FIXTURES.maximum));
export const CollaborationDesigner: Story = { parameters: { fixture: ROUTE_CASES.designer, journey: 'collaboration' } };
export const CollaborationNoMerge: Story = {
  parameters: { fixture: COLLABORATION_CASES.designer, journey: 'collaboration' },
};
export const NothingMerged: Story = ending({ ...FIXTURES.guardian, figures: EDGE_CASES.nothingMerged });
export const Visitor: Story = { parameters: { fixture: FIXTURES.guardian, invitation: { href: '/' } } };
export const SkippedToTheCard: Story = { parameters: { fixture: FIXTURES.guardian, played: false } };
export const NotableContributor: Story = ending(withAwards(FIXTURES.guardian, AWARDS.contributor, ON_GITLAB_COM));
export const ContributorLevelAwarded: Story = ending(withAwards(FIXTURES.mentor, AWARDS.levelledUp, ON_GITLAB_COM));
export const TopContributorLevel: Story = ending(
  withAwards(FIXTURES.engine, AWARDS.topContributorLevel, ON_GITLAB_COM),
);
export const ContributorJourneySelfManaged: Story = ending(
  withAwards(FIXTURES.guardian, AWARDS.contributor, SELF_MANAGED),
);
export const PrivateYear: Story = {
  args: { got: 2 },
  parameters: { fixture: ROUTE_CASES.private, levels: 3, collectibles: 2 },
};
export const PrivateYearAwarded: Story = {
  args: { got: 2 },
  parameters: { fixture: ROUTE_CASES.privateAwarded, levels: 3, collectibles: 2 },
};
export const SampleCodeYear: Story = {
  parameters: { fixture: ROUTE_CASES.private, journey: 'sample-code', levels: 12 },
};
export const SampleCollaborationYearVisitor: Story = {
  parameters: { fixture: ROUTE_CASES.private, journey: 'sample-collaboration', levels: 13, invitation: { href: '/' } },
};
