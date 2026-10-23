import { clamp } from './stage';

const LEAD_IN = 1.1;

const SECTION_LENGTH = 1;

const SETTLED_POINT = 0.6;

export const SCRUB = 0.5;

const svh = (screens: number) => `${Math.round(screens * 100)}svh`;

export const frameSection = (index: number, length = SECTION_LENGTH) => ({
  height: svh(1 + length),
  landing: svh(index === 0 ? 0 : length * SETTLED_POINT),
});

export interface Section {
  start: number;
  end: number;
}

export interface Timeline {
  current: number;
  page: number;
  stage: { frame: number; progress: number };
  sections: number[];
}

const progressIn = (scroll: number, { start, end }: Section): number =>
  end > start ? clamp((scroll - start) / (end - start)) : Number(scroll > start);

const frameAt = (scroll: number, sections: readonly Section[]): number =>
  Math.max(
    0,
    sections.findLastIndex(({ start }) => start <= scroll),
  );

export const stagePhases = (progress: number) => ({
  hop: clamp((progress - 0.08) / 0.42),
  arrive: clamp((progress - 0.3) / 0.62),
  action: clamp((progress - 0.42) / 0.52),
});

export const SETTLED = stagePhases(1);

export const pinnedStage = (progress: number, length = SECTION_LENGTH): number =>
  (LEAD_IN + clamp(progress) * length) / (LEAD_IN + length);

export const frameMoment = (progress: number) => stagePhases(pinnedStage(progress));

export const timelineAt = (
  scroll: number,
  sections: readonly Section[],
  viewport: number,
  reduced: boolean,
): Timeline => {
  const stretches = sections.map(({ start, end }) => ({ start: Math.max(0, start - LEAD_IN * viewport), end }));
  const frame = frameAt(scroll, stretches);
  const stretch = stretches[frame];
  return {
    current: frameAt(scroll + viewport / 2, sections),
    page: progressIn(scroll, { start: sections[0]?.start ?? 0, end: sections.at(-1)?.end ?? 0 }),
    stage: { frame, progress: stretch ? progressIn(scroll, stretch) : 0 },
    sections: sections.map((section) => (reduced ? 1 : progressIn(scroll, section))),
  };
};
