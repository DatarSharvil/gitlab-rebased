import { entered } from './frameProgress';

export const scrollCueOpacity = (progress: number, reducedMotion: boolean): number =>
  reducedMotion ? 1 : 1 - entered(progress);
