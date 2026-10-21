import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import type { PersonalityFigures } from '../codePersonality';
import { FIGURES, PERSONALITIES, withheld } from './figureFixtures';
import { FRAME_PARAMETERS, NARROW, onStoryBackground, PROGRESS_ARG_TYPES, WIDE } from './frameStorybook';
import PersonalityFrame from './PersonalityFrame.vue';

const personalityOf = ({
  totalAuthoredMRs,
  totalReviewedMRs,
  totalLinesAdded,
  totalLinesDeleted,
}: PersonalityFigures): PersonalityFigures => ({
  totalAuthoredMRs,
  totalReviewedMRs,
  totalLinesAdded,
  totalLinesDeleted,
});

const meta = {
  component: PersonalityFrame,
  argTypes: PROGRESS_ARG_TYPES,
  args: { ...personalityOf(FIGURES.typical), capabilities: EVERY_CAPABILITY, progress: 1, flip: false },
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
} satisfies Meta<typeof PersonalityFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: personalityOf(FIGURES.zero) };

export const One: Story = { args: personalityOf(FIGURES.one) };

export const Typical: Story = {};

export const Large: Story = { args: personalityOf(FIGURES.large) };

export const LargeNarrow: Story = { args: personalityOf(FIGURES.large), globals: NARROW };

export const LargeWide: Story = { args: personalityOf(FIGURES.large), globals: WIDE };

export const Flipped: Story = { args: { flip: true } };

export const Guardian: Story = { args: personalityOf(PERSONALITIES.guardian) };

export const Mentor: Story = { args: personalityOf(PERSONALITIES.mentor) };

export const Machine: Story = { args: personalityOf(PERSONALITIES.machine) };

export const Builder: Story = { args: personalityOf(PERSONALITIES.builder) };

export const Refactorer: Story = { args: personalityOf(PERSONALITIES.refactorer) };

export const RefactorerNarrow: Story = { args: personalityOf(PERSONALITIES.refactorer), globals: NARROW };

export const Artisan: Story = { args: personalityOf(PERSONALITIES.artisan) };

export const DiffStatsWithheld: Story = { args: { capabilities: withheld('diffStats') } };

export const DiffStatsWithheldNarrow: Story = { args: { capabilities: withheld('diffStats') }, globals: NARROW };

export const FillingUp: Story = { args: { progress: 0.5 } };
