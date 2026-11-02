import type { StageGeometry } from './stage';
import type { CanvasOf } from './storyPainter';

export interface PixelGrid {
  columns: number;
  rows: number;
  pixels: Uint8ClampedArray;
}

export interface RowSlice {
  from: number;
  rows: number;
  y: number;
}

export const imageOf = (canvasOf: CanvasOf, { columns, rows, pixels }: PixelGrid): HTMLCanvasElement | undefined => {
  const image = canvasOf(columns, rows);
  const context = image.getContext('2d');
  if (!context) return undefined;
  const data = context.createImageData(columns, rows);
  data.data.set(pixels);
  context.putImageData(data, 0, 0);
  return image;
};

export const rowsOnScreen = (
  rows: number,
  camera: number,
  cell: number,
  { middle, height }: Pick<StageGeometry, 'middle' | 'height'>,
): RowSlice => {
  const top = camera - middle / cell;
  const from = Math.max(0, Math.floor(top));
  return {
    from,
    rows: Math.min(rows - from, Math.ceil(height / cell) + 2),
    y: Math.round((from - top) * cell),
  };
};

export const drawRows = (
  context: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  columns: number,
  cell: number,
  { from, rows, y }: RowSlice,
): void => {
  if (rows <= 0) return;
  context.imageSmoothingEnabled = false;
  context.drawImage(image, 0, from, columns, rows, 0, y, columns * cell, rows * cell);
};

export const spark = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  arms: number,
  alpha: number,
): void => {
  context.globalAlpha = alpha;
  context.fillRect(x, y, size, size);
  for (let arm = 1; arm <= arms; arm++) {
    context.globalAlpha = alpha * (1 - (arm - 1) / (arms + 1));
    context.fillRect(x - arm * size, y, size, size);
    context.fillRect(x + arm * size, y, size, size);
    context.fillRect(x, y - arm * size, size, size);
    context.fillRect(x, y + arm * size, size, size);
  }
};
