export const COUNTED_BY = 0.3;

export const clampProgress = (progress: number): number => Math.min(Math.max(progress, 0), 1);

export const entered = (progress: number): number => Math.min(clampProgress(progress) / COUNTED_BY, 1);

export const shownProgress = (progress: number, reducedMotion: boolean): number =>
  reducedMotion ? 1 : clampProgress(progress);
