import { kept, type Remembering } from '../../index/kept';

export const SEEN_KEY = 'rebased:bug-run:seen-title';

export type Context = 'play' | 'gather';

export type Phase = 'title' | 'playing' | 'paused' | 'ending' | 'over' | 'still';

export const opensOn = (context: Context, storage: () => Remembering): Extract<Phase, 'title' | 'playing'> =>
  context === 'gather' && kept(SEEN_KEY, storage).get() ? 'playing' : 'title';

export const markSeen = (context: Context, storage: () => Remembering): void => {
  if (context === 'gather') kept(SEEN_KEY, storage).set('1');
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
