import type { FrameCopyText } from './frameCopy';

export const FINALE_HEADLINE = ['The software', ' the world needs is waiting', ' to be built.'] as const;

export const finaleFrameCopy = (): FrameCopyText => ({
  headline: FINALE_HEADLINE.join(''),
  body: [['You’ve already begun. Keep building.']],
});

const COLUMNS = 18;
const ROWS = 7;
const PITCH = 8;

/** The block's user space: the dots' grid, which the SVG stretches over the block. */
export const HALFTONE_VIEW = { width: COLUMNS * PITCH, height: ROWS * PITCH } as const;

export const halftoneDots = (mirrored: boolean) =>
  Array.from({ length: ROWS }, (_, row) =>
    Array.from({ length: COLUMNS }, (_, column) => {
      const across = column / (COLUMNS - 1);
      const t = Math.min(1, (mirrored ? 1 - across : across) * 0.82 + (row / (ROWS - 1)) * 0.18);
      return { x: PITCH / 2 + column * PITCH, y: PITCH / 2 + row * PITCH, radius: 1.05 + 2.7 * t };
    }),
  ).flat();
