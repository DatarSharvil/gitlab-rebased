import type { ArchetypeKey } from '../../index/archetype';
import type { Drawing } from '../../index/game/end/drawList';
import { emblemArt } from '../../index/game/end/emblemArt';
import { paintDrawing } from '../../index/game/end/paintCard';

export const canvasOf = (width: number, height: number) =>
  Object.assign(document.createElement('canvas'), { width: Math.max(1, width | 0), height: Math.max(1, height | 0) });

export const artDrawing = (key: ArchetypeKey, size: number, t: number, build?: number): Drawing => ({
  width: size,
  height: size,
  ops: [{ kind: 'raster', raster: emblemArt(key, size, t, build), x: 0, y: 0, w: size, h: size }],
});

export const paintArt = (canvas: HTMLCanvasElement, key: ArchetypeKey, size: number, t: number, build?: number) =>
  paintDrawing(canvas, artDrawing(key, size, t, build), canvasOf);
