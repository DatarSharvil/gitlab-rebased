import type { Rgb } from '../index/palette';

export const screened = (top: Rgb, under: Rgb): Rgb =>
  [0, 1, 2].map((at) => 255 - ((255 - (top[at] ?? 0)) * (255 - (under[at] ?? 0))) / 255) as unknown as Rgb;

const linear = (value: number) => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

export const luminance = ([r = 0, g = 0, b = 0]: readonly number[]): number =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

export const contrast = (one: Rgb, other: Rgb): number => {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
};
