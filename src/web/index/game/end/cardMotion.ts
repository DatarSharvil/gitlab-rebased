export const CARD_MOTION = {
  /** How much of the card is on screen before it shimmers in. */
  visible: 0.45,
  /** From the card being visible to the shimmer starting, the first time only. */
  delay: 350,
  /** The shimmer: a mask sweeping left to right behind a diagonal band. */
  sweep: 1100,
  /** From the shimmer starting to the emblem starting to build. */
  buildAfter: 600,
  /** The build, top rows first. */
  build: 2600,
  /** One frame of the live layer: about 12.5 a second. */
  frame: 80,
  /** One frame of the archetype panel's thumbnails: about 10 a second. */
  thumbFrame: 100,
  /** The live layer's square, a multiple of 128 so the art's grain stays on whole pixels. */
  liveSize: 640,
  thumbSize: 256,
  /** WCAG 2.2.2: what moves on its own beside other content stops within five seconds. */
  moving: 5000,
  /** The moment a still frame shows. */
  stillAt: 1,
  /** The live layer's place on the card: the art window, 52 and 796 of 900 across, 52 of 1240 down. */
  livePosition: { left: '5.7778%', top: '4.1935%', width: '88.4444%' },
} as const;

/** How far the emblem has built, 0 to past 1, `elapsed` ms into the shimmer; undefined once it is built. */
export const buildAt = (elapsed: number): number | undefined => {
  const t = (elapsed - CARD_MOTION.buildAfter) / CARD_MOTION.build;
  return t >= 1.02 ? undefined : t;
};

export interface FrameState {
  now: number;
  last: number;
  hidden: boolean;
  onScreen: boolean;
  every?: number;
}

/** Whether the live layer draws a frame now: never while the tab is hidden or the card is off screen. */
export const frameDue = ({ now, last, hidden, onScreen, every = CARD_MOTION.frame }: FrameState) =>
  !hidden && onScreen && now - last >= every;

/** Whether the card moves at all: with reduced motion it shows its still, with no shimmer and no live layer. */
export const cardMoves = ({ reduced, archetype }: { reduced: boolean; archetype: string | null }) =>
  !reduced && archetype !== null;
