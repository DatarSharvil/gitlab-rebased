const SECTION_LENGTH = 1;

const SETTLED_POINT = 0.6;

export const SCRUB = 0.5;

export const currentFrame = (scroll: number, viewport: number, starts: readonly number[]): number =>
  Math.max(
    0,
    starts.findLastIndex((start) => start <= scroll + viewport / 2),
  );

const svh = (screens: number) => `${Math.round(screens * 100)}svh`;

export const frameSection = (index: number, length = SECTION_LENGTH) => ({
  height: svh(1 + length),
  landing: svh(index === 0 ? 0 : length * SETTLED_POINT),
});
