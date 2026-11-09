import type { Decorator, Meta } from '@storybook/vue3-vite';
import { h, type VNode } from 'vue';
import { FIXTURE_YEAR, FIXTURES } from '../figureFixtures';
import StoryCanvas from '../StoryCanvas.vue';
import type { FrameStage } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { storyFrames } from '../storyFrames';
import { pinnedStage } from '../timeline';
import RenderedFrame from './RenderedFrame.vue';

const PROGRESS_ARG_TYPES = { progress: { control: { type: 'range', min: 0, max: 1, step: 0.01 } } } as const;

export const FRAME_HOLDER = 'gl-relative gl-grid gl-min-h-svh';

const holdFrame: Decorator = (story) => ({ setup: () => () => h('div', { class: FRAME_HOLDER }, [h(story())]) });

const FULLSCREEN = { argTypes: PROGRESS_ARG_TYPES, parameters: { layout: 'fullscreen' } };

export const FRAME_META = { ...FULLSCREEN, decorators: [holdFrame] };

export const figuresStory = (figures: StoryFigures) => ({ parameters: { figures } });

const onStage = (frame: VNode, stage: FrameStage, progress: number) =>
  h('div', { class: FRAME_HOLDER }, [
    frame,
    h(StoryCanvas, { stages: [undefined, stage], frame: 1, progress: pinnedStage(progress) }),
  ]);

export const frameMeta = (id: string, progress: number): Meta<{ progress: number }> => ({
  ...FULLSCREEN,
  args: { progress },
  render: (args, { parameters }) => {
    const figures: StoryFigures = parameters.figures ?? FIXTURES.guardian.figures;
    const context = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };
    const frame = storyFrames(figures, context).find((each) => each.id === id);
    if (!frame) throw new Error(`the story has no ${id} frame`);
    return () => onStage(h(RenderedFrame, { frame, progress: args.progress }), frame.stage, args.progress);
  },
});

export const onStageMeta = (stage: FrameStage) => {
  const holdStage: Decorator = (story, { args }) => ({
    setup: () => () => onStage(h(story()), stage, Number(args.progress ?? 1)),
  });
  return { ...FRAME_META, decorators: [holdStage] };
};
