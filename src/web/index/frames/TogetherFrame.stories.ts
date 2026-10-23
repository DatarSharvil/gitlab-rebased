import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { StoryFigures } from '../storyFigures';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { contentFrameMeta, PROGRESS_ARG_TYPES, stageOf } from './frameStorybook';
import TogetherFrame from './TogetherFrame.vue';
import { togetherStage } from './togetherStage';

const meta = {
  title: 'Frames/Together',
  ...contentFrameMeta((cells, { topCollaborators }) => togetherStage(cells, topCollaborators)),
  component: TogetherFrame,
  argTypes: { ...PROGRESS_ARG_TYPES, uniqueCollaborators: { control: 'number' } },
  args: {
    uniqueCollaborators: FIXTURES.guardian.figures.uniqueCollaborators,
    topCollaborators: FIXTURES.guardian.figures.topCollaborators,
    progress: 0.8,
  },
} satisfies Meta<typeof TogetherFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

const reader = (figures: StoryFigures): Story => ({
  args: { uniqueCollaborators: figures.uniqueCollaborators, topCollaborators: figures.topCollaborators },
  parameters: stageOf(figures),
});

export const Minimum = reader(FIXTURES.minimum.figures);
export const Sparse = reader(FIXTURES.sparse.figures);
export const Maximum = reader(FIXTURES.maximum.figures);
export const Guardian = reader(FIXTURES.guardian.figures);
export const Mentor = reader(FIXTURES.mentor.figures);
export const Engine = reader(FIXTURES.engine.figures);
export const Pioneer = reader(FIXTURES.pioneer.figures);
export const Refactorer = reader(FIXTURES.refactorer.figures);
export const Artisan = reader(FIXTURES.artisan.figures);

const top = FIXTURES.guardian.figures.topCollaborators;

export const OneStandsOut: Story = {
  name: 'One stands out',
  ...reader({ ...FIXTURES.guardian.figures, topCollaborators: top.slice(0, 1) }),
};

export const OneFullRing: Story = {
  name: 'One full ring',
  ...reader({ ...FIXTURES.guardian.figures, topCollaborators: top.slice(0, 3) }),
};

export const NothingMerged = reader(EDGE_CASES.nothingMerged);
