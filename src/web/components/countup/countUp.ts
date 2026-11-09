export type Ease = (t: number) => number;

export const easeOutExpo: Ease = (t) => ((1 - 2 ** (-10 * t)) * 1024) / 1023;

export const easeOutQuad: Ease = (t) => 1 - (1 - t) ** 2;

export interface CountTiming {
  duration: number;
  delay?: number;
  stagger?: number;
  ease: Ease;
}

export const countedAt = (
  to: number,
  index: number,
  elapsed: number,
  { duration, delay = 0, stagger = 0, ease }: CountTiming,
): number => {
  const progress = Math.min(1, Math.max(0, (elapsed - delay - index * stagger) / duration));
  return progress === 1 ? to : to * ease(progress);
};
