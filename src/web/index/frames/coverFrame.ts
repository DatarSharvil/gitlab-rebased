import { smooth } from '../stage';
import type { FrameCopyText } from './frameCopy';

export const coverFrameCopy = (username: string, gitlabYear: string): FrameCopyText => ({
  headline: ['Rebased ', { figure: gitlabYear, dim: true }],
  body: [
    username
      ? [{ figure: `@${username}` }, ', let’s see where you went this year.']
      : ['Let’s see where you went this year.'],
  ],
});

export const COVER_COLUMN = 'pb-[calc(7rem_+_min(100%_-_3rem,_28vh))]';

const FADES_FROM = 0.6;

export const coverPresence = (progress: number, reducedMotion: boolean): number =>
  reducedMotion ? 1 : 1 - smooth((progress - FADES_FROM) / (1 - FADES_FROM));
