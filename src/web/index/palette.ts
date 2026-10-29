import { lerp } from './stage';

export type Rgb = readonly [number, number, number];

export const WHITE: Rgb = [255, 244, 234];
export const COOL: Rgb = [232, 240, 255];
export const PEACH: Rgb = [255, 190, 140];
export const ORANGE: Rgb = [255, 138, 58];
export const PINK: Rgb = [255, 79, 160];
export const PURPLE: Rgb = [138, 107, 255];
export const LAVENDER: Rgb = [165, 138, 230];
export const HOT: Rgb = [255, 230, 212];
const TEAL: Rgb = [31, 209, 200];
const MAGENTA: Rgb = [255, 79, 216];
export const INK: Rgb = [244, 241, 248];
export const SOFT_INK: Rgb = [200, 196, 214];
export const MUTED_INK: Rgb = [165, 161, 182];
export const BG: Rgb = [19, 18, 25];
export const HAIRLINE_INK: Rgb = [255, 255, 255];
export const GRID_INK: Rgb = [176, 178, 204];

export const MONO = '"GitLab Mono", ui-monospace, monospace';

export const css = (colour: Rgb, alpha = 1): string => {
  const [r, g, b] = colour.map(Math.round);
  return alpha < 1 ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`;
};

type Stops = readonly (readonly [offset: number, colour: Rgb])[];

export const MARK_STOPS: Stops = [
  [0, [241, 81, 104]],
  [0.55, [223, 65, 152]],
  [1, [165, 79, 176]],
];

export const TANUKI_ORANGE: Rgb = [252, 109, 38];

export const TANUKI_PINK: Rgb = [229, 60, 151];

export const TANUKI_PURPLE: Rgb = [119, 89, 194];

export const STORY_INKS = {
  '--ink': css(INK),
  '--orange': css(TANUKI_ORANGE),
  '--mute': css(MUTED_INK),
  '--bg': css(BG),
};

export const mix = (from: Rgb, to: Rgb, t: number): [number, number, number] => [
  lerp(from[0], to[0], t),
  lerp(from[1], to[1], t),
  lerp(from[2], to[2], t),
];

export const shimmer = (along: number, strength: number): [number, number, number] => {
  const t = (((along % 1) + 1) % 1) * 2;
  return mix(t < 1 ? mix(TEAL, MAGENTA, t) : mix(MAGENTA, ORANGE, t - 1), WHITE, 0.22 * strength);
};
