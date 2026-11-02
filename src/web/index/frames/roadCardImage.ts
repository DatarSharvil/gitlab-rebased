import { BG, css, MONO } from '../palette';
import { type CardFont, type Paint, type RoadCardDraw, roadCardDrawing } from './roadCardDrawing';
import type { RoadCard } from './yourCardFrame';

const SANS = "'GitLab Sans', system-ui, sans-serif";

const fontOf = ({ family, size }: CardFont) => `400 ${size}px ${family === 'mono' ? MONO : SANS}`;

const fillOf = (context: CanvasRenderingContext2D, paint: Paint): string | CanvasGradient => {
  if (typeof paint === 'string') return paint;
  const gradient = context.createLinearGradient(paint.from.x, paint.from.y, paint.to.x, paint.to.y);
  for (const [offset, colour] of paint.stops) gradient.addColorStop(offset, colour);
  return gradient;
};

const spaced = (context: CanvasRenderingContext2D, spacing: number) => {
  if ('letterSpacing' in context) context.letterSpacing = `${spacing}px`;
};

const paintDraw = (context: CanvasRenderingContext2D, draw: RoadCardDraw) => {
  switch (draw.kind) {
    case 'rect':
      context.beginPath();
      context.roundRect(draw.x, draw.y, draw.width, draw.height, draw.radius ?? 0);
      context.fillStyle = fillOf(context, draw.fill);
      context.fill();
      if (draw.stroke) {
        context.strokeStyle = draw.stroke;
        context.lineWidth = 1;
        context.stroke();
      }
      return;
    case 'text':
      context.font = fontOf(draw.font);
      spaced(context, draw.spacing);
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      context.fillStyle = draw.colour;
      context.fillText(draw.text, draw.x, draw.y, draw.fit);
      spaced(context, 0);
      return;
    case 'path':
      context.save();
      context.translate(draw.x, draw.y);
      context.scale(draw.scale, draw.scale);
      context.globalAlpha = draw.alpha ?? 1;
      context.fillStyle = fillOf(context, draw.fill);
      context.fill(new Path2D(draw.d));
      context.restore();
      return;
  }
};

export const roadCardImage = async (card: RoadCard): Promise<Blob | null> => {
  try {
    await document.fonts?.ready;
    const drawing = roadCardDrawing(card);
    const canvas = document.createElement('canvas');
    canvas.width = drawing.width;
    canvas.height = drawing.height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.fillStyle = css(BG);
    context.fillRect(0, 0, drawing.width, drawing.height);
    for (const draw of drawing.draws) paintDraw(context, draw);
    return await new Promise((done) => canvas.toBlob(done, 'image/png'));
  } catch {
    return null;
  }
};
