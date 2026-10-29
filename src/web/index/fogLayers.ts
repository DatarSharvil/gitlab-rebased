import { backdropInk, backdropTile } from './backdrop';
import { threshold } from './dither';
import { fogOf, lightAt } from './fog';
import { BG, mix, PEACH, PURPLE, type Rgb } from './palette';
import type { StageGeometry } from './stage';
import type { StageMotion } from './stageTween';
import type { CanvasOf, Layer, StoryScene } from './storyPainter';

const DRIFT = 0.5;
const FLOOR: Rgb = mix(BG, PURPLE, 0.12);
const WARM_FLOOR: Rgb = mix(BG, PEACH, 0.26);
const STONE = { across: 8, down: 6 };
const FLOOR_SHARE = 0.34;

export const backdropPixel = ({ mobile }: StageGeometry): number => (mobile ? 4 : 5);

export const backdropShift = (step: number, time: number, still: boolean): number =>
  Math.round(step + (still ? 0 : time * DRIFT));

const onStone = (x: number, y: number) => {
  const row = Math.floor(y / STONE.down);
  return y % STONE.down !== 0 && (x + (row % 2) * (STONE.across / 2)) % STONE.across !== 0;
};

const lit = (ink: Rgb, seen: number, warm: number): Rgb => {
  const gain = 0.35 + 0.65 * seen;
  const tinted = warm > 0 ? mix(ink, PEACH, warm * 0.35) : ink;
  return [Math.min(255, tinted[0] * gain), Math.min(255, tinted[1] * gain), Math.min(255, tinted[2] * gain)];
};

const floorOf = (level: number, warm: number): Rgb => {
  const ink = warm > 0 ? mix(FLOOR, WARM_FLOOR, warm) : FLOOR;
  const gain = 0.6 + 0.4 * level;
  return [ink[0] * gain, ink[1] * gain, ink[2] * gain];
};

interface PixelLayer {
  width: number;
  height: number;
  pixel: number;
  image: ImageData;
  small: HTMLCanvasElement;
  smallContext: CanvasRenderingContext2D;
  big: HTMLCanvasElement;
  bigContext: CanvasRenderingContext2D;
  gutter: CanvasPattern;
}

const pixelLayerOf = (
  canvasOf: CanvasOf,
  layer: PixelLayer | undefined,
  width: number,
  height: number,
  pixel: number,
): PixelLayer | undefined => {
  if (layer?.width === width && layer.height === height && layer.pixel === pixel) return layer;
  const small = canvasOf(width, height);
  const big = canvasOf(width * pixel, height * pixel);
  const square = canvasOf(pixel, pixel);
  const smallContext = small.getContext('2d');
  const bigContext = big.getContext('2d');
  const squareContext = square.getContext('2d');
  if (!smallContext || !bigContext || !squareContext) return undefined;
  squareContext.fillRect(0, 0, pixel - 1, pixel - 1);
  const gutter = bigContext.createPattern(square, 'repeat');
  if (!gutter) return undefined;
  const image = smallContext.createImageData(width, height);
  return { width, height, pixel, image, small, smallContext, big, bigContext, gutter };
};

const flushPixels = (layer: PixelLayer, alpha: number): Layer => {
  const { small, smallContext, image, big, bigContext, gutter, pixel, width, height } = layer;
  const [w, h] = [width * pixel, height * pixel];
  smallContext.putImageData(image, 0, 0);
  bigContext.globalCompositeOperation = 'copy';
  bigContext.imageSmoothingEnabled = false;
  bigContext.drawImage(small, 0, 0, width, height, 0, 0, w, h);
  bigContext.globalCompositeOperation = 'destination-in';
  bigContext.fillStyle = gutter;
  bigContext.fillRect(0, 0, w, h);
  return { alpha, draw: (context) => context.drawImage(big, 0, 0, w, h, 0, 0, w, h) };
};

export const fogLayers = (canvasOf: CanvasOf) => {
  let layer: PixelLayer | undefined;

  return (
    { stages, frame, progress, time, still, forced }: StoryScene,
    geometry: StageGeometry,
    motion: StageMotion,
  ): Layer[] => {
    if (forced || !geometry.width || !geometry.height) return [];
    const fog = fogOf(stages, frame, progress, geometry, motion);
    if (fog.level < 0.01 || !fog.to) return [];
    const pixel = backdropPixel(geometry);
    const width = Math.ceil(geometry.width / pixel);
    const height = Math.ceil(geometry.height / pixel);
    layer = pixelLayerOf(canvasOf, layer, width, height, pixel);
    if (!layer) return [];
    const to = backdropTile(fog.to);
    const from = fog.from ? backdropTile(fog.from) : undefined;
    const shift = backdropShift(fog.step, time, still);
    const { data } = layer.image;
    data.fill(0);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const { level, warm } = lightAt(fog.lights, (x + 0.5) * pixel, (y + 0.5) * pixel);
        const cut = threshold(x, y);
        const tile = fog.blend >= 1 || threshold(x + 3, y + 5) < fog.blend ? to : from;
        const ink = tile && backdropInk(tile, x + shift, y);
        const seen = Math.max(fog.through, level);
        let colour: Rgb | undefined;
        if (ink && seen > cut * 0.9) colour = lit(ink, seen, warm);
        else if (level * FLOOR_SHARE > cut && onStone(x + shift, y)) colour = floorOf(level, warm);
        if (!colour) continue;
        const at = (y * width + x) * 4;
        data[at] = colour[0];
        data[at + 1] = colour[1];
        data[at + 2] = colour[2];
        data[at + 3] = 255;
      }
    }
    return [flushPixels(layer, fog.level)];
  };
};
