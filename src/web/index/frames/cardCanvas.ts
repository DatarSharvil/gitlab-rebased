import { CARD_GROUND, css, MARK_STOPS, MONO, TANUKI_INK } from '../palette';
import { GRAIN_SIZE, grainTile, type MaterialLayer, material } from './cardMaterial';
import {
  CARD_SIZE,
  type CardArt,
  type CardComposition,
  cardFont,
  cardPaint,
  cardSheen,
  composeCard,
  TANUKI_PATH,
  TANUKI_VIEW,
} from './cardScene';
import type { CardFace } from './yourCardFrame';

let grain: HTMLCanvasElement | undefined;

const grainCanvas = () => {
  if (grain) return grain;
  grain = document.createElement('canvas');
  grain.width = grain.height = GRAIN_SIZE;
  grain.getContext('2d')?.putImageData(new ImageData(grainTile(), GRAIN_SIZE, GRAIN_SIZE), 0, 0);
  return grain;
};

const paintLayer = (context: CanvasRenderingContext2D, layer: MaterialLayer) => {
  const whole = () => context.fillRect(0, 0, CARD_SIZE, CARD_SIZE);
  switch (layer.kind) {
    case 'fill':
      context.fillStyle = layer.colour;
      return whole();
    case 'linear': {
      const gradient = context.createLinearGradient(...layer.from, ...layer.to);
      for (const [offset, colour] of layer.stops) gradient.addColorStop(offset, colour);
      context.fillStyle = gradient;
      return whole();
    }
    case 'radial': {
      const gradient = context.createRadialGradient(layer.x, layer.y, 0, layer.x, layer.y, layer.radius);
      gradient.addColorStop(0, layer.inner);
      gradient.addColorStop(1, layer.outer);
      context.fillStyle = gradient;
      return whole();
    }
    case 'rects':
      context.fillStyle = layer.colour;
      for (const rect of layer.rects) context.fillRect(...rect);
      return;
    case 'circle':
      context.fillStyle = layer.colour;
      context.beginPath();
      context.arc(layer.x, layer.y, layer.radius, 0, 2 * Math.PI);
      return context.fill();
    case 'dither':
      layer.lit.forEach((lit, index) => {
        context.fillStyle = lit ? layer.light : layer.dark;
        const x = index % layer.columns;
        const y = Math.floor(index / layer.columns);
        context.fillRect(x * layer.cell, y * layer.cell, layer.cell, layer.cell);
      });
      return;
    case 'glyphs':
      context.font = `${layer.size}px ${MONO}`;
      context.textBaseline = 'top';
      for (const glyph of layer.glyphs) {
        context.globalAlpha = glyph.alpha;
        context.fillStyle = glyph.colour;
        context.fillText(glyph.text, glyph.x, glyph.y);
      }
      context.globalAlpha = 1;
      return;
    case 'specks':
      context.fillStyle = layer.colour;
      for (const speck of layer.specks) {
        context.globalAlpha = speck.alpha;
        context.fillRect(speck.x, speck.y, speck.size, speck.size);
      }
      context.globalAlpha = 1;
      return;
    case 'grain': {
      const pattern = context.createPattern(grainCanvas(), 'repeat');
      if (!pattern) return;
      context.globalCompositeOperation = layer.blend;
      context.globalAlpha = layer.alpha;
      context.fillStyle = pattern;
      whole();
      context.globalAlpha = 1;
      context.globalCompositeOperation = 'source-over';
      return;
    }
  }
};

const grounds = new Map<string, HTMLCanvasElement>();

const groundOf = (key: CardArt['look']['material']) => {
  const id = key ?? 'none';
  let ground = grounds.get(id);
  if (!ground) {
    ground = document.createElement('canvas');
    ground.width = ground.height = CARD_SIZE;
    const context = ground.getContext('2d');
    if (context) for (const layer of material(key)) paintLayer(context, layer);
    grounds.set(id, ground);
  }
  return ground;
};

export const paintCard = (
  context: CanvasRenderingContext2D,
  size: number,
  art: CardArt,
  wave?: number,
  time = 0,
): void => {
  const scale = size / CARD_SIZE;
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.drawImage(groundOf(art.look.material), 0, 0, CARD_SIZE, CARD_SIZE);
  for (const { x, y, width, height, colour } of cardPaint(art.cells, art.look, wave, time)) {
    context.fillStyle = colour;
    context.fillRect(Math.round(x - width / 2), Math.round(y - height / 2), Math.round(width), Math.round(height));
  }
  if (wave === undefined) return;
  context.globalCompositeOperation = 'screen';
  paintLayer(context, cardSheen(wave));
  context.globalCompositeOperation = 'source-over';
};

const spaced = (context: CanvasRenderingContext2D, spacing: number) => {
  if ('letterSpacing' in context) context.letterSpacing = `${spacing}px`;
};

const drawComposition = (context: CanvasRenderingContext2D, card: CardComposition, art: CanvasImageSource) => {
  context.fillStyle = CARD_GROUND;
  context.fillRect(0, 0, card.width, card.height);
  context.drawImage(art, card.art.x, card.art.y, card.art.size, card.art.size);

  const { tanuki } = card;
  const scale = tanuki.width / TANUKI_VIEW.width;
  context.save();
  context.translate(tanuki.x, tanuki.y);
  context.scale(scale, scale);
  context.translate(-TANUKI_VIEW.x, -TANUKI_VIEW.y);
  context.fillStyle = TANUKI_INK;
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
  context.roundRect(avatar.x, avatar.y, avatar.size, avatar.size, avatar.radius);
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
