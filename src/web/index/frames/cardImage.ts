import { css, MARK_STOPS } from '../palette';
import {
  type CardComposition,
  COMPOSED_GROUND,
  cardFont,
  composeCard,
  TANUKI_PATH,
  TANUKI_VIEW,
} from './cardComposition';
import { paintCard } from './paintCard';
import type { CardFace } from './yourCardFrame';
import { CARD_SIZE, type CardArt } from './yourCardStage';

const AVATAR_RADIUS = 5;

const spaced = (context: CanvasRenderingContext2D, spacing: number) => {
  if ('letterSpacing' in context) context.letterSpacing = `${spacing}px`;
};

const drawComposition = (context: CanvasRenderingContext2D, card: CardComposition, art: CanvasImageSource) => {
  context.fillStyle = COMPOSED_GROUND;
  context.fillRect(0, 0, card.width, card.height);
  context.drawImage(art, card.art.x, card.art.y, card.art.size, card.art.size);

  const { tanuki } = card;
  context.save();
  context.translate(tanuki.x, tanuki.y);
  context.scale(tanuki.width / TANUKI_VIEW.width, tanuki.height / TANUKI_VIEW.height);
  context.translate(-TANUKI_VIEW.x, -TANUKI_VIEW.y);
  context.fillStyle = '#fff';
  context.fill(new Path2D(TANUKI_PATH));
  context.restore();

  const ground = card.labelGround;
  context.fillStyle = ground.colour;
  context.fillRect(ground.x, ground.y, ground.width, ground.height);

  const { avatar } = card;
  const gradient = context.createLinearGradient(0, avatar.y, 0, avatar.y + avatar.size);
  for (const [offset, colour] of MARK_STOPS) gradient.addColorStop(offset, css(colour));
  context.fillStyle = gradient;
  context.beginPath();
  context.roundRect(avatar.x, avatar.y, avatar.size, avatar.size, AVATAR_RADIUS);
  context.fill();

  for (const text of card.texts) {
    context.font = cardFont(text);
    spaced(context, text.spacing);
    context.fillStyle = text.colour;
    context.textAlign = text.align;
    context.textBaseline = text.baseline;
    context.fillText(text.text, text.x, text.y);
  }
  spaced(context, 0);
};

export const cardImage = async (face: CardFace, art: CardArt, year: string): Promise<Blob | null> => {
  try {
    await document.fonts?.ready;
    const artCanvas = document.createElement('canvas');
    artCanvas.width = artCanvas.height = CARD_SIZE;
    const artContext = artCanvas.getContext('2d');
    if (!artContext) return null;
    paintCard(artContext, CARD_SIZE, art);

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return null;
    const measure = (text: string, font: string, spacing: number) => {
      context.font = font;
      spaced(context, spacing);
      return context.measureText(text).width;
    };
    const card = composeCard(face, art.look, year, measure);
    canvas.width = card.width;
    canvas.height = card.height;
    drawComposition(context, card, artCanvas);
    return await new Promise((done) => canvas.toBlob(done, 'image/png'));
  } catch {
    return null;
  }
};
