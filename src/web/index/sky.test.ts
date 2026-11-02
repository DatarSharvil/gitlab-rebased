import { describe, expect, it } from 'vitest';
import { coverStage } from './frames/coverStage';
import { BG, INK, MUTED_INK, type Rgb, TANUKI_ORANGE } from './palette';
import { coverOf, skyOf } from './sky';
import type { FrameStage } from './stage';
import { worldOf } from './world';

const screened = (top: Rgb, under: Rgb): Rgb =>
  [0, 1, 2].map((at) => 255 - ((255 - (top[at] ?? 0)) * (255 - (under[at] ?? 0))) / 255) as unknown as Rgb;

const luminance = (colour: Rgb) => {
  const [r = 0, g = 0, b = 0] = colour.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (one: Rgb, other: Rgb) => {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
};

const STORY: FrameStage[] = [coverStage(), { label: 'a room', side: 'right', road: 5 }];

describe('the sunset', () => {
  it.each([
    ['a wide screen', 1280, 0.5, 26],
    ['a phone', 390, 1, -20],
  ] as const)('keeps the cover’s copy readable over the sky on %s', (_, width, across, below) => {
    const world = worldOf(STORY, width);
    const sky = skyOf(world);
    const { camera } = coverOf(world);
    const unreadable = new Set<string>();
    for (let row = 0; row < Math.min(sky.rows, camera + below); row++) {
      for (let column = 0; column < world.columns * across; column++) {
        const at = (row * sky.columns + column) * 4;
        const ground = [...sky.pixels.slice(at, at + 3)] as unknown as Rgb;
        for (const text of [INK, MUTED_INK, TANUKI_ORANGE]) {
          if (contrast(screened(text, ground), screened(BG, ground)) < 4.5) unreadable.add(ground.join(','));
        }
      }
    }
    expect([...unreadable]).toEqual([]);
  });
});
