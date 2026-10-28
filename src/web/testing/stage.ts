import type { FrameStage, StageMark, StageMoment } from '../index/stage';

export const SETTLED_MOMENT: StageMoment = { arrive: 1, action: 1, time: 0, walker: 0 };

export const marksOf = (stage: FrameStage, moment: Partial<StageMoment> = {}): StageMark[] => {
  const at = { ...SETTLED_MOMENT, ...moment };
  return [...(stage.scenery?.(at) ?? []), ...(stage.marks?.(at) ?? [])];
};

export const textsOf = (stage: FrameStage, moment: Partial<StageMoment> = {}): string[] =>
  marksOf(stage, moment).flatMap((mark) => (mark.kind === 'text' ? [mark.text] : []));
