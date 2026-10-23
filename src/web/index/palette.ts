import type { ArchetypeKey } from './archetype';
import { lerp } from './stage';

export type Rgb = readonly [number, number, number];

export const WHITE: Rgb = [255, 244, 234];
export const COOL: Rgb = [232, 240, 255];
export const PEACH: Rgb = [255, 190, 140];
export const ORANGE: Rgb = [255, 138, 58];
export const PINK: Rgb = [255, 79, 160];
export const PURPLE: Rgb = [138, 107, 255];
export const HOT: Rgb = [255, 230, 212];
const TEAL: Rgb = [31, 209, 200];
const MAGENTA: Rgb = [255, 79, 216];
export const INK: Rgb = [244, 241, 248];
export const SOFT_INK: Rgb = [200, 196, 214];
export const MUTED_INK: Rgb = [165, 161, 182];
export const BG: Rgb = [19, 18, 25];
export const HAIRLINE_INK: Rgb = [255, 255, 255];
export const GRID_INK: Rgb = [176, 178, 204];
const AQUA: Rgb = [53, 224, 208];
const BLUE: Rgb = [79, 139, 255];
const AMBER: Rgb = [255, 179, 71];
const STEEL: Rgb = [174, 178, 208];
export const CARD_INK: Rgb = [12, 11, 18];
export const CARD_SHADE: Rgb = [21, 20, 27];

export const MONO = '"GitLab Mono", ui-monospace, monospace';

export const css = (colour: Rgb, alpha = 1): string => {
  const [r, g, b] = colour.map(Math.round);
  return alpha < 1 ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`;
};

type Stops = readonly (readonly [offset: number, colour: Rgb])[];

const gradient = (angle: string, stops: Stops): string =>
  `linear-gradient(${angle}, ${stops.map(([offset, colour]) => `${css(colour)} ${Math.round(offset * 100)}%`).join(', ')})`;

export const CARD_GROUND = '#0b0a10';
export const CARD_EDGE = '#22202c';
export const TANUKI_INK = css(HAIRLINE_INK);

export const CARD_ACCENTS: Record<ArchetypeKey, string> = {
  guardian: '#9fb6d6',
  mentor: css(AMBER),
  engine: '#ff6a3a',
  pioneer: '#ff5fa2',
  refactorer: '#d8f55a',
  artisan: '#c79bff',
};

export const NO_ARCHETYPE_ACCENT = '#a99bf0';

const FOIL = gradient('105deg', [
  [0, STEEL],
  [0.12, [198, 201, 224]],
  [0.24, HAIRLINE_INK],
  [0.29, [196, 242, 255]],
  [0.34, [255, 205, 242]],
  [0.4, HAIRLINE_INK],
  [0.5, [191, 194, 220]],
  [0.6, STEEL],
  [0.72, HAIRLINE_INK],
  [0.76, [255, 233, 208]],
  [0.8, HAIRLINE_INK],
  [1, STEEL],
]);

export const MARK_STOPS: Stops = [
  [0, [241, 81, 104]],
  [0.55, [223, 65, 152]],
  [1, [165, 79, 176]],
];

const FACT_MARK = gradient('180deg', MARK_STOPS);

export const STORY_INKS = {
  '--ink': css(INK),
  '--mute': css(MUTED_INK),
  '--bg': css(BG),
  '--foil': FOIL,
  '--fact-mark': FACT_MARK,
};

export const HALFTONE_INKS = { forward: [ORANGE, PINK, PURPLE, AQUA], mirrored: [AQUA, BLUE, MAGENTA, AMBER] };

export const mix = (from: Rgb, to: Rgb, t: number): [number, number, number] => [
  lerp(from[0], to[0], t),
  lerp(from[1], to[1], t),
  lerp(from[2], to[2], t),
];

export const shimmer = (along: number, strength: number): [number, number, number] => {
  const t = (((along % 1) + 1) % 1) * 2;
  return mix(t < 1 ? mix(TEAL, MAGENTA, t) : mix(MAGENTA, ORANGE, t - 1), WHITE, 0.22 * strength);
};
