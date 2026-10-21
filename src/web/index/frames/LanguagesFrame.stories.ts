import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { EDGE_CASES, FIGURES, withheld } from './figureFixtures';
import { FRAME_PARAMETERS, NARROW, onStoryBackground, PROGRESS_ARG_TYPES, WIDE } from './frameStorybook';
import LanguagesFrame from './LanguagesFrame.vue';

const meta = {
  component: LanguagesFrame,
  argTypes: PROGRESS_ARG_TYPES,
  args: { topLanguages: FIGURES.typical.topLanguages, capabilities: EVERY_CAPABILITY, progress: 1, flip: false },
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
} satisfies Meta<typeof LanguagesFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: { topLanguages: FIGURES.zero.topLanguages } };

export const One: Story = { args: { topLanguages: FIGURES.one.topLanguages } };

export const Typical: Story = {};

export const Large: Story = { args: { topLanguages: FIGURES.large.topLanguages } };

export const LargeNarrow: Story = { args: { topLanguages: FIGURES.large.topLanguages }, globals: NARROW };

export const LargeWide: Story = { args: { topLanguages: FIGURES.large.topLanguages }, globals: WIDE };

export const DiffStatsWithheld: Story = { args: { capabilities: withheld('diffStats') } };

export const NoLanguages: Story = { args: { topLanguages: EDGE_CASES.noLanguages.topLanguages } };

export const OneLanguage: Story = { args: { topLanguages: EDGE_CASES.oneLanguage.topLanguages } };

export const LongLanguageNames: Story = { args: { topLanguages: EDGE_CASES.longLanguageNames.topLanguages } };

export const Flipped: Story = { args: { flip: true } };

export const CountingUp: Story = { args: { progress: 0.15 } };
