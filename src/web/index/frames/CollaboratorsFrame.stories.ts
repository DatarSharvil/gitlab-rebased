import type { Meta, StoryObj } from '@storybook/vue3-vite';
import CollaboratorsFrame from './CollaboratorsFrame.vue';
import { FIGURES } from './figureFixtures';
import { FRAME_PARAMETERS, NARROW, onStoryBackground, PROGRESS_ARG_TYPES, WIDE } from './frameStorybook';

const meta = {
  component: CollaboratorsFrame,
  argTypes: { ...PROGRESS_ARG_TYPES, uniqueCollaborators: { control: 'number' } },
  args: { uniqueCollaborators: FIGURES.typical.uniqueCollaborators, progress: 1, flip: false },
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
} satisfies Meta<typeof CollaboratorsFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: { uniqueCollaborators: FIGURES.zero.uniqueCollaborators } };

export const One: Story = { args: { uniqueCollaborators: FIGURES.one.uniqueCollaborators } };

export const Typical: Story = {};

export const Large: Story = { args: { uniqueCollaborators: FIGURES.large.uniqueCollaborators } };

export const LargeNarrow: Story = { args: { uniqueCollaborators: FIGURES.large.uniqueCollaborators }, globals: NARROW };

export const LargeWide: Story = { args: { uniqueCollaborators: FIGURES.large.uniqueCollaborators }, globals: WIDE };

export const Flipped: Story = { args: { flip: true }, globals: WIDE };

export const CountingUp: Story = { args: { uniqueCollaborators: FIGURES.large.uniqueCollaborators, progress: 0.15 } };
