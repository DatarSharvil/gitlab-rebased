const COUNTED_BY = 0.3;

const clampProgress = (progress: number): number => Math.min(Math.max(progress, 0), 1);

export const entered = (progress: number): number => Math.min(clampProgress(progress) / COUNTED_BY, 1);

export const shownProgress = (progress: number, reducedMotion: boolean): number =>
  reducedMotion ? 1 : clampProgress(progress);

const COPY_IN = 0.15;
const COPY_OUT = 0.9;
const FOIL_STARTS = 0.75;
const FOIL_STOPS = 0.05;

const smooth = (t: number): number => {
  const x = clampProgress(t);
  return x * x * (3 - 2 * x);
};

export const copyPresence = (progress: number, reducedMotion: boolean): number =>
  reducedMotion ? 1 : smooth(progress / COPY_IN) * (1 - smooth((progress - COPY_OUT) / (1 - COPY_OUT)));

export const foilPlays = (playing: boolean, presence: number): boolean =>
  playing ? presence >= FOIL_STOPS : presence > FOIL_STARTS;
