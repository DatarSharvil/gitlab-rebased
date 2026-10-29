import { backdropPixel } from './fogLayers';
import { type Lit, TRAVEL } from './lights';
import { BG, css, INK, mix, type Rgb, WHITE } from './palette';
import { breath, type GridPoint, lerp, type StageGeometry, smoother } from './stage';
import { leadLayer } from './stageLayers';
import { hash2 } from './stageLayouts';
import { LEAD_SIZE } from './stageTween';
import type { Layer, StoryScene } from './storyPainter';

const VEIL = { copy: 0.88, dim: 0.5, across: 0.55, down: 0.5 };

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

const copyVeil = ({ width, height, mobile }: StageGeometry, onLeft: boolean, alpha: number): Layer => ({
  alpha,
  blend: 'destination-out',
  draw: (context) => {
    const reach = mobile ? height * VEIL.down : width * VEIL.across;
    const [from, to] = onLeft || mobile ? [0, reach] : [width, width - reach];
    const veil = mobile ? context.createLinearGradient(0, 0, 0, to) : context.createLinearGradient(from, 0, to, 0);
    veil.addColorStop(0, css(BG, VEIL.copy));
    veil.addColorStop(0.55, css(BG, VEIL.copy));
    veil.addColorStop(1, css(BG, 0));
    context.fillStyle = veil;
    if (mobile) context.fillRect(0, 0, width, reach);
    else context.fillRect(Math.min(from, to), 0, reach, height);
  },
});

const dimVeil = ({ width, height }: StageGeometry, alpha: number): Layer => ({
  alpha,
  blend: 'destination-out',
  draw: (context) => {
    context.fillStyle = css(BG);
    context.fillRect(0, 0, width, height);
  },
});

const veilsOf = (geometry: StageGeometry, { copyOnLeft, dim }: Lit, withCopy: boolean): Layer[] =>
  [
    ...(withCopy ? [copyVeil(geometry, true, copyOnLeft), copyVeil(geometry, false, 1 - copyOnLeft)] : []),
    dimVeil(geometry, dim * VEIL.dim),
  ].filter(({ alpha = 1 }) => alpha > 0.01);

export const lightLayers = ({ still, stages, frame }: StoryScene, geometry: StageGeometry, lit: Lit) => {
  const { head, twinkles, bursts, drift } = lit;
  const veils = veilsOf(geometry, lit, stages[frame]?.side !== undefined);
  if (!head || !geometry.width || !geometry.height) return { veils, layers: [] };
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
  return {
    veils,
    layers: [
      { draw: squares([...twinkling, ...risen], backdropPixel(geometry)) },
      leadLayer(geometry, head, LEAD_SIZE * (still ? 1 : breath(drift))),
    ],
  };
};
