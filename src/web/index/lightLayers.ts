import { type Lit, lightPixel, TRAVEL } from './lights';
import { css, INK, mix, type Rgb, WHITE } from './palette';
import { breath, type GridPoint, lerp, type StageGeometry, smoother } from './stage';
import { leadLayer } from './stageLayers';
import { hash2 } from './stageLayouts';
import { LEAD_SIZE } from './stageTween';
import type { Layer, StoryScene } from './storyPainter';

interface Point extends GridPoint {
  colour: Rgb;
  alpha: number;
}

const squares =
  (points: readonly Point[], pixel: number): Layer['draw'] =>
  (context) => {
    for (const { x, y, colour, alpha } of points) {
      if (alpha <= 0.01) continue;
      context.fillStyle = css(colour, Math.min(1, alpha));
      context.fillRect(
        Math.round(x / pixel) * pixel - (pixel - 1) / 2,
        Math.round(y / pixel) * pixel - (pixel - 1) / 2,
        pixel - 1,
        pixel - 1,
      );
    }
  };

export const lightLayers = ({ still }: StoryScene, geometry: StageGeometry, lit: Lit): Layer[] => {
  const { head, twinkles, bursts, drift } = lit;
  if (!head || !geometry.width || !geometry.height) return [];
  const risen = bursts.flatMap(({ ink, points }) =>
    points.flatMap(({ from, since }): Point[] => {
      const along = (drift - since) / TRAVEL;
      if (along < 0 || along >= 1) return [];
      const travelled = smoother(along);
      const bend = Math.sin(Math.PI * travelled) * 0.18;
      return [
        {
          x: lerp(from.x, head.x, travelled) - (head.y - from.y) * bend,
          y: lerp(from.y, head.y, travelled) + (head.x - from.x) * bend,
          colour: mix(ink, WHITE, 0.3 * travelled),
          alpha: Math.min(1, along * 8) * (1 - smoother((along - 0.85) / 0.15)),
        },
      ];
    }),
  );
  const twinkling = twinkles.map(({ x, y, id }) => ({
    x,
    y,
    colour: INK,
    alpha: still ? 0.5 : 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(drift * 1.3 + 2 * Math.PI * hash2(id, 31))),
  }));
  return [
    { draw: squares([...twinkling, ...risen], lightPixel(geometry)) },
    leadLayer(geometry, head, LEAD_SIZE * (still ? 1 : breath(drift))),
  ];
};
