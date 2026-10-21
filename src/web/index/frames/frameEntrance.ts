const ENTRANCE_END = 0.3;

export const entered = (progress: number): number => Math.min(Math.max(progress / ENTRANCE_END, 0), 1);
