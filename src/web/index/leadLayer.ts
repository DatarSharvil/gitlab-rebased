import { css, mix, type Rgb } from './palette';
import type { GridPoint } from './stage';
import type { Layer } from './storyPainter';

const SHIMMER: readonly Rgb[] = [
  [252, 109, 38],
  [255, 127, 193],
  [229, 60, 151],
  [165, 138, 230],
  [119, 89, 194],
];
const CORE: Rgb = [255, 244, 236];
const GLOW = { from: [255, 190, 170] as Rgb, to: [229, 60, 151] as Rgb, reach: 8, strength: 0.45 };
const PULSE = 0.38;
const TURN = 2.4;

const shimmerAt = (turn: number): Rgb => {
  const along = (((turn % 1) + 1) % 1) * SHIMMER.length;
  const from = Math.floor(along);
  return mix(SHIMMER[from % SHIMMER.length] ?? CORE, SHIMMER[(from + 1) % SHIMMER.length] ?? CORE, along - from);
};

export const leadLayer = (cell: number, { x, y }: GridPoint, alpha: number, time: number, still: boolean): Layer => ({
  alpha,
  draw: (context) => {
    const size = Math.max(2, Math.round(cell * 0.6));
    const [left, top] = [Math.round(x - size / 2), Math.round(y - size / 2)];
    const pulse = still ? 1 : 0.5 + 0.5 * Math.sin(time / PULSE);
    const ink = css(shimmerAt(still ? 0 : time / TURN));
    const base = context.globalAlpha;
    const reach = size * GLOW.reach;
    const glow = context.createRadialGradient(left, top, 0, left, top, reach);
    glow.addColorStop(0, css(GLOW.from, GLOW.strength));
    glow.addColorStop(1, css(GLOW.to, 0));
    context.fillStyle = glow;
    context.fillRect(left - reach, top - reach, reach * 2, reach * 2);
    context.fillStyle = ink;
    const arms = 3 + (pulse > 0.6 ? 1 : 0);
    context.fillRect(left, top, size, size);
    for (let arm = 1; arm <= arms; arm++) {
      context.globalAlpha = base * (1 - (arm - 1) / (arms + 1));
      context.fillRect(left - arm * size, top, size, size);
      context.fillRect(left + arm * size, top, size, size);
      context.fillRect(left, top - arm * size, size, size);
      context.fillRect(left, top + arm * size, size, size);
    }
    context.globalAlpha = base * (0.4 + 0.5 * pulse);
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      context.fillRect(left + dx * size, top + dy * size, size, size);
    }
    context.globalAlpha = base;
    context.fillStyle = css(CORE);
    context.fillRect(left, top, size, size);
  },
});
