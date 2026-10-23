import { smooth } from '../stage';
import type { FrameCopyText } from './frameCopy';

export const coverFrameCopy = (username: string, gitlabYear: string): FrameCopyText => ({
  headline: `Rebased ${gitlabYear}`,
  body: [['Your year, one bright point at a time.']],
  caption: [['for', username ? `@${username}` : undefined]],
});

const FADES_FROM = 0.6;

export const coverPresence = (progress: number, reducedMotion: boolean): number =>
  reducedMotion ? 1 : 1 - smooth((progress - FADES_FROM) / (1 - FADES_FROM));
