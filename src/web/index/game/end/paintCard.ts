import type { CanvasOf } from '../kitDither';
import type { CardFont, Drawing, Linear, Measure, Op, Raster, Rounded, Stops } from './drawList';

type G = CanvasRenderingContext2D;

const SANS = '"GitLab Sans", system-ui, sans-serif';
const MONO = '"GitLab Mono", ui-monospace, monospace';

export const canvasFont = ({ family, weight, size }: CardFont) =>
  `${weight} ${size}px ${family === 'mono' ? MONO : SANS}`;

const spaced = (g: G, spacing: number) => {
  if (!('letterSpacing' in g)) return false;
  g.letterSpacing = `${spacing}px`;
  return true;
};

export const canvasMeasure =
  (g: G): Measure =>
  (text, font) => {
    g.font = canvasFont(font);
    spaced(g, 0);
    return g.measureText(text).width;
  };

const rasters = new WeakMap<Raster, HTMLCanvasElement>();

const canvasOfRaster = (raster: Raster, canvasOf: CanvasOf) => {
  const known = rasters.get(raster);
  if (known) return known;
  const canvas = canvasOf(raster.width, raster.height);
  const image = new ImageData(raster.width, raster.height);
  image.data.set(raster.data);
  canvas.getContext('2d')?.putImageData(image, 0, 0);
  rasters.set(raster, canvas);
  return canvas;
};

const stopped = (gradient: CanvasGradient, stops: Stops) => {
  for (const [offset, colour] of stops) gradient.addColorStop(offset, colour);
  return gradient;
};

const linear = (g: G, { from, to, stops }: Linear) => stopped(g.createLinearGradient(...from, ...to), stops);

const rounded = (g: G, { x, y, w, h, r }: Rounded) => {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
};

const writeText = (g: G, op: Extract<Op, { kind: 'text' }>) => {
  g.font = canvasFont(op.font);
  g.fillStyle = op.gradient ? linear(g, op.gradient) : op.colour;
  g.globalAlpha = op.alpha ?? 1;
  g.textBaseline = 'alphabetic';
  if (spaced(g, op.spacing) || op.spacing === 0) g.fillText(op.text, op.x, op.y);
  else {
    let x = op.x;
    for (const char of op.text) {
      g.fillText(char, x, op.y);
      x += g.measureText(char).width + op.spacing;
    }
  }
  spaced(g, 0);
  g.globalAlpha = 1;
};

const paintOp = (g: G, op: Op, canvasOf: CanvasOf) => {
  switch (op.kind) {
    case 'fill':
      g.fillStyle = op.colour;
      g.fillRect(op.x, op.y, op.w, op.h);
      return;
    case 'rrect':
      rounded(g, op);
      if (op.fill) {
        g.fillStyle = op.fill;
        g.fill();
      }
      if (op.stroke) {
        g.strokeStyle = op.stroke;
        g.lineWidth = op.lineWidth ?? 1;
        g.stroke();
      }
      return;
    case 'linear':
      g.fillStyle = linear(g, op);
      g.fillRect(op.x, op.y, op.w, op.h);
      return;
    case 'radial':
      g.fillStyle = stopped(g.createRadialGradient(op.cx, op.cy, 0, op.cx, op.cy, op.r), op.stops);
      g.fillRect(op.x, op.y, op.w, op.h);
      return;
    case 'disc':
      g.fillStyle = op.colour;
      g.beginPath();
      g.arc(op.cx, op.cy, op.r, 0, Math.PI * 2);
      g.fill();
      return;
    case 'raster':
      g.imageSmoothingEnabled = !!op.smooth;
      g.imageSmoothingQuality = 'high';
      g.drawImage(canvasOfRaster(op.raster, canvasOf), op.x, op.y, op.w, op.h);
      g.imageSmoothingEnabled = false;
      return;
    case 'grain': {
      const pattern = g.createPattern(canvasOfRaster(op.raster, canvasOf), 'repeat');
      if (!pattern) return;
      g.globalCompositeOperation = op.blend;
      g.globalAlpha = op.alpha;
      g.fillStyle = pattern;
      g.fillRect(op.x, op.y, op.w, op.h);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      return;
    }
    case 'text':
      writeText(g, op);
      return;
    case 'path':
      g.save();
      g.translate(op.x, op.y);
      g.scale(op.scale, op.scale);
      g.fillStyle = op.colour;
      g.fill(new Path2D(op.d));
      g.restore();
      return;
    case 'group':
      g.save();
      g.translate(op.x, op.y);
      g.scale(op.scale, op.scale);
      if (op.clip) {
        rounded(g, op.clip);
        g.clip();
      }
      for (const inner of op.ops) paintOp(g, inner, canvasOf);
      g.restore();
      return;
  }
};

export const paintDrawing = (canvas: HTMLCanvasElement, drawing: Drawing, canvasOf: CanvasOf) => {
  canvas.width = drawing.width;
  canvas.height = drawing.height;
  const g = canvas.getContext('2d');
  if (!g) return;
  g.imageSmoothingEnabled = false;
  for (const op of drawing.ops) paintOp(g, op, canvasOf);
};
