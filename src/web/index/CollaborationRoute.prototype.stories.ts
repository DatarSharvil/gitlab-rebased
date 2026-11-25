import type { ArgTypes, Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { ARCHETYPE_KEYS } from './archetype';
import {
  collaborationLevels,
  collaborationPlans,
  DEFAULT_CHOICES,
  DESIGNER,
  DESIGNER_CONTEXT,
  DESIGNER_FIGURES,
  PLACES,
  type RouteChoices,
} from './collaborationRoute.prototype';
import { MOMENTS, type Moment } from './game/playLevel';
import StoryGame from './StoryGame.vue';
import StoryRun from './StoryRun.vue';
import type { LevelId } from './storyLevels';

type Args = RouteChoices & { moment: Moment };

const CHOICES: Record<keyof RouteChoices, { options: readonly string[]; description: string }> = {
  first: {
    options: ['any contribution', 'first issue opened'],
    description: 'The stone marks the first contribution of any kind, or the first issue opened (which has a title)',
  },
  rank: {
    options: ['contributions', 'comments'],
    description: 'Projects ranked, and blocks and beacons sized, by all contributions or by comments alone',
  },
  perMonth: {
    options: ['contributions', 'active days'],
    description: 'Each month measured in contributions, or in days with at least one contribution',
  },
  studioLeads: {
    options: ['approvals', 'designs'],
    description: 'Which of the two the headline leads with and the counter counts',
  },
  studioAfter: {
    options: PLACES.filter((id) => id !== 'your-class'),
    description: 'Where the new level sits in the run',
  },
  archetype: {
    options: ARCHETYPE_KEYS,
    description: 'Placeholder: the collaboration rule is P3’s question, so pick the class by hand',
  },
  tally: {
    options: ['comments and approvals', 'the class signal'],
    description: 'The two tallies under the relic: the card defaults, or the two figures the class was read from',
  },
};

const hidden = Object.fromEntries(Object.keys(CHOICES).map((name) => [name, { table: { disable: true } }])) as Partial<
  ArgTypes<Args>
>;

const toggles = (...names: (keyof RouteChoices)[]): Partial<ArgTypes<Args>> =>
  Object.fromEntries(
    names.map((name) => [
      name,
      {
        control: { type: 'inline-radio' },
        options: [...CHOICES[name].options],
        description: CHOICES[name].description,
        table: { disable: false },
      },
    ]),
  ) as Partial<ArgTypes<Args>>;

const choicesOf = ({ moment: _, ...choices }: Args): RouteChoices => choices;

const meta = {
  title: 'Prototype/Collaboration route',
  parameters: { layout: 'fullscreen' },
  argTypes: { moment: { control: { type: 'inline-radio' }, options: [...MOMENTS] }, ...hidden },
  args: { moment: 'playable', ...DEFAULT_CHOICES },
  render: (args, { parameters }) => {
    const place: LevelId = parameters.place;
    const choices = choicesOf(args);
    const stories = collaborationLevels(DESIGNER_FIGURES, DESIGNER_CONTEXT, choices);
    const story = stories.find(({ id }) => id === place);
    if (!story) throw new Error(`the collaboration figures leave ${place} out of the run`);
    const plan = collaborationPlans(choices).find(({ id }) => id === place);
    if (!plan) throw new Error(`no plan builds ${place}`);
    return () =>
      h(StoryGame, {
        key: JSON.stringify(args),
        story,
        level: plan.build(story, DESIGNER_CONTEXT),
        moment: args.moment,
        route: plan.route(),
      });
  },
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Run: Story = {
  argTypes: {
    moment: { table: { disable: true } },
    ...toggles('first', 'rank', 'perMonth', 'studioLeads', 'studioAfter', 'archetype', 'tally'),
  },
  render: (args) => {
    const choices = choicesOf(args);
    const route = {
      stories: collaborationLevels(DESIGNER_FIGURES, DESIGNER_CONTEXT, choices),
      plans: collaborationPlans(choices),
    };
    return () =>
      h(StoryRun, {
        key: JSON.stringify(args),
        figures: DESIGNER.figures,
        context: DESIGNER_CONTEXT,
        opens: 'boot',
        route,
      });
  },
  tags: ['live'],
};

export const Boot: Story = { parameters: { place: 'boot' }, tags: ['live'] };
export const FirstContribution: Story = {
  name: 'First contribution',
  parameters: { place: 'first-commit' },
  argTypes: toggles('first'),
  tags: ['live'],
};
export const Boardwalk: Story = { parameters: { place: 'boardwalk' }, tags: ['live'] };
export const Studio: Story = {
  name: 'The studio (new)',
  parameters: { place: 'studio' },
  argTypes: toggles('studioLeads'),
  tags: ['live'],
};
export const GlowWater: Story = { name: 'Glow water', parameters: { place: 'glow-water' }, tags: ['live'] };
export const FirstLight: Story = { name: 'First light', parameters: { place: 'first-light' }, tags: ['live'] };
export const Camp: Story = { parameters: { place: 'camp' }, argTypes: toggles('rank'), tags: ['live'] };
export const Beacons: Story = { parameters: { place: 'beacons' }, argTypes: toggles('rank'), tags: ['live'] };
export const BigClimb: Story = {
  name: 'The big climb',
  parameters: { place: 'big-climb' },
  argTypes: toggles('perMonth'),
  tags: ['live'],
};
export const StiltVillage: Story = { name: 'Stilt village', parameters: { place: 'stilt-village' }, tags: ['live'] };
export const Complex: Story = { name: 'The complex', parameters: { place: 'complex' }, tags: ['live'] };
export const Canal: Story = {
  name: 'The canal',
  parameters: { place: 'canal' },
  argTypes: toggles('perMonth'),
  tags: ['live'],
};
export const Workshop: Story = { name: 'The workshop', parameters: { place: 'achievements' }, tags: ['live'] };
export const YourClass: Story = {
  name: 'Your class',
  parameters: { place: 'your-class' },
  argTypes: toggles('archetype', 'tally'),
  tags: ['live'],
};
