import type { Decorator } from '@storybook/vue3-vite';
import { h } from 'vue';
import { EVERY_CAPABILITY, type RunCapabilities } from '~/shared/capabilities';
import StoryStage from '../StoryStage.vue';
import { type FrameStage, type StageCells, stageCells, stageProgress } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { FIXTURES, type StoryFixture } from './figureFixtures';

export const PROGRESS_ARG_TYPES = { progress: { control: { type: 'range', min: 0, max: 1, step: 0.01 } } } as const;

export const FRAME_HOLDER = 'gl-relative gl-grid gl-min-h-svh';

const holdFrame: Decorator = (story) => ({ setup: () => () => h('div', { class: FRAME_HOLDER }, [h(story())]) });

export const FRAME_META = {
  argTypes: PROGRESS_ARG_TYPES,
  parameters: { layout: 'fullscreen' },
  decorators: [holdFrame],
};

export const stageOf = (figures: StoryFigures) => ({ figures });

export const stageFrom = ({ figures, capabilities }: StoryFixture) => ({ figures, capabilities });

type StageSources = StoryFigures & { capabilities: RunCapabilities };

export const contentFrameMeta = (stage: (cells: StageCells, sources: StageSources) => FrameStage, frame = 1) => {
  const holdStage: Decorator = (story, { args, parameters }) => {
    const figures: StoryFigures = parameters.figures ?? FIXTURES.guardian.figures;
    const capabilities: RunCapabilities = parameters.capabilities ?? EVERY_CAPABILITY;
    const stages = Array.from({ length: frame + 1 }, (_, index) =>
      index === frame ? stage(stageCells(figures.totalMergedMRs), { ...figures, capabilities }) : undefined,
    );
    return {
      setup: () => () =>
        h('div', { class: FRAME_HOLDER }, [
          h(story()),
          h(StoryStage, { stages, frame, progress: stageProgress(Number(args.progress ?? 1)) }),
        ]),
    };
  };
  return { ...FRAME_META, decorators: [holdStage] };
};
