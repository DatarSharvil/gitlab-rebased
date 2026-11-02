import { BG, css, MONO } from '../palette';
import { type CardFont, type Paint, type RoadCardDraw, roadCardDrawing } from './roadCardDrawing';
import { CARD, CARD_INKS, type RoadCard, ringPlaces, STAMP, STAMP_WEAR, stampWords } from './yourCardFrame';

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

const paintStamp = (
  context: CanvasRenderingContext2D,
  { x, y, size, year }: Extract<RoadCardDraw, { kind: 'stamp' }>,
) => {
  const centre = STAMP.view / 2;
  const words = stampWords(year);
  context.save();
  context.translate(x, y);
  context.rotate((CARD.stamp.turn * Math.PI) / 180);
  context.scale(size / STAMP.view, size / STAMP.view);
  context.translate(-centre, -centre);
  context.globalAlpha = CARD.stamp.opacity;
  context.fillStyle = CARD_INKS.backing;
  context.beginPath();
  context.arc(centre, centre, STAMP.backing, 0, 2 * Math.PI);
  context.fill();
  context.strokeStyle = CARD_INKS.stamp;
  for (const [radius, line] of STAMP.rings) {
    context.lineWidth = line;
    context.beginPath();
    context.arc(centre, centre, radius, 0, 2 * Math.PI);
    context.stroke();
  }
  context.fillStyle = CARD_INKS.stamp;
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  context.font = fontOf({ family: 'mono', size: STAMP.ring.size });
  const letters = [...words.ring];
  const places = ringPlaces(letters.map((letter) => context.measureText(letter).width));
  letters.forEach((letter, index) => {
    const place = places[index];
    if (!place) return;
    context.save();
    context.translate(place.x, place.y);
    context.rotate((place.turn * Math.PI) / 180);
    context.fillText(letter, 0, 0);
    context.restore();
  });
  context.font = fontOf({ family: 'mono', size: STAMP.middle.size });
  context.fillText(words.middle, centre, STAMP.middle.baseline);
  context.fillStyle = CARD_INKS.backing;
  context.fill(new Path2D(STAMP_WEAR));
  context.restore();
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
    case 'stamp':
      paintStamp(context, draw);
      return;
  }
};

export const roadCardImage = async (card: RoadCard, year: string): Promise<Blob | null> => {
  try {
    await document.fonts?.ready;
    const drawing = roadCardDrawing(card, year);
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
