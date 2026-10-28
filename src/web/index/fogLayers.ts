import { backdropInk, backdropTile } from './backdrop';
import { fogOf, lightAt } from './fog';
import { threshold } from './ground';
import { flushPixels, type PixelLayer, pixelLayerOf } from './groundLayers';
import { BG, mix, PEACH, PURPLE, type Rgb } from './palette';
import type { StageGeometry } from './stage';
import type { StageMotion } from './stageTween';
import type { CanvasOf, Layer, StoryScene } from './storyPainter';

const DRIFT = 0.5;
const FLOOR: Rgb = mix(BG, PURPLE, 0.16);
const WARM_FLOOR: Rgb = mix(BG, PEACH, 0.26);
const STONE = { across: 8, down: 6 };
const FLOOR_SHARE = 0.42;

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
    const pixel = geometry.mobile ? 4 : 5;
    const width = Math.ceil(geometry.width / pixel);
    const height = Math.ceil(geometry.height / pixel);
    layer = pixelLayerOf(canvasOf, layer, width, height, pixel);
    if (!layer) return [];
    const to = backdropTile(fog.to);
    const from = fog.from ? backdropTile(fog.from) : undefined;
    const shift = Math.round(fog.step + (still ? 0 : time * DRIFT));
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
        else if (level * FLOOR_SHARE * fog.floor > cut && onStone(x + shift, y)) colour = floorOf(level, warm);
        if (!colour) continue;
        const at = (y * width + x) * 4;
        data[at] = colour[0];
        data[at + 1] = colour[1];
        data[at + 2] = colour[2];
        data[at + 3] = 255;
      }
    }
    Object.assign(layer.box, { left: 0, top: 0, right: width - 1, bottom: height - 1 });
    const flushed = flushPixels(layer, fog.level, 'source-over');
    return flushed ? [flushed] : [];
  };
};
