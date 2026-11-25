import { attempt, type Remembering, SEEN_KEY } from './storage';

export type Context = 'play' | 'gather';

export type Phase = 'title' | 'playing' | 'paused' | 'ending' | 'over' | 'still';

export const opensOn = (context: Context, storage: () => Remembering): Extract<Phase, 'title' | 'playing'> =>
  context === 'gather' && attempt(() => storage().getItem(SEEN_KEY), null) ? 'playing' : 'title';

export const markSeen = (context: Context, storage: () => Remembering): void => {
  if (context === 'gather') attempt(() => storage().setItem(SEEN_KEY, '1'), undefined);
};

export type OpenedFrom = 'opening' | 'paused' | 'over';

export interface WayOut {
  label: 'Play' | 'Resume';
  action: 'begin' | 'resume';
  escape: 'leave' | Extract<Phase, 'paused' | 'over'>;
  runner: boolean;
}

const WAYS_OUT: Readonly<Record<OpenedFrom, WayOut>> = {
  opening: { label: 'Play', action: 'begin', escape: 'leave', runner: true },
  paused: { label: 'Resume', action: 'resume', escape: 'paused', runner: true },
  over: { label: 'Play', action: 'begin', escape: 'over', runner: false },
};

export const wayOut = (from: OpenedFrom): WayOut => WAYS_OUT[from];
