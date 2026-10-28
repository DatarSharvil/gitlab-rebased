import { smooth } from '../stage';
import type { FrameCopyText } from './frameCopy';

export const coverFrameCopy = (username: string, gitlabYear: string): FrameCopyText => ({
  headline: ['Build Log ', { figure: gitlabYear, key: true }],
  body: [
    username
      ? [{ figure: `@${username}` }, ', let’s see where you went this year.']
      : ['Let’s see where you went this year.'],
  ],
});

const FADES_FROM = 0.6;

export const coverPresence = (progress: number, reducedMotion: boolean): number =>
  reducedMotion ? 1 : 1 - smooth((progress - FADES_FROM) / (1 - FADES_FROM));
