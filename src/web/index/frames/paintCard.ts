import { GRAIN_SIZE, grainTile, MATERIAL_SIZE, type MaterialLayer, material } from './cardMaterial';
import { CARD_SIZE, type CardArt, cardPaint, cardSheen } from './yourCardStage';

let grain: HTMLCanvasElement | undefined;

const grainCanvas = () => {
  if (grain) return grain;
  grain = document.createElement('canvas');
  grain.width = grain.height = GRAIN_SIZE;
  grain.getContext('2d')?.putImageData(new ImageData(grainTile(), GRAIN_SIZE, GRAIN_SIZE), 0, 0);
  return grain;
};

const paintLayer = (context: CanvasRenderingContext2D, layer: MaterialLayer) => {
  const whole = () => context.fillRect(0, 0, MATERIAL_SIZE, MATERIAL_SIZE);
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
      context.font = layer.font;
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
    ground.width = ground.height = MATERIAL_SIZE;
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
  for (const { x, y, width, height, colour, core } of cardPaint(art.cells, art.look, wave, time)) {
    context.fillStyle = colour;
    context.fillRect(Math.round(x - width / 2), Math.round(y - height / 2), Math.round(width), Math.round(height));
    if (core > 0) {
      context.fillStyle = `rgba(12,11,18,${core})`;
      context.fillRect(Math.round(x - 2), Math.round(y - 2), 4, 4);
    }
  }
  if (wave === undefined) return;
  const { from, to, stops, peak } = cardSheen(wave);
  const sheen = context.createLinearGradient(...from, ...to);
  sheen.addColorStop(stops[0], 'rgba(255,255,255,0)');
  sheen.addColorStop(stops[1], `rgba(255,255,255,${peak.toFixed(3)})`);
  sheen.addColorStop(stops[2], 'rgba(255,255,255,0)');
  context.globalCompositeOperation = 'screen';
  context.fillStyle = sheen;
  context.fillRect(0, 0, CARD_SIZE, CARD_SIZE);
  context.globalCompositeOperation = 'source-over';
};
