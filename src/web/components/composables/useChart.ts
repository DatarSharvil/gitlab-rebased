import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed } from 'vue';
import { chartTheme, inkedCells, type Tile, tileWidth } from '../charts';
import { useDarkMode } from './useDarkMode';

const tiles = new Map<string, HTMLCanvasElement>();

const paint = (tile: Tile): HTMLCanvasElement => {
  const key = `${tile.preset}|${tile.color}|${tile.density}|${tile.cell}`;
  const drawn = tiles.get(key);
  if (drawn) return drawn;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = tileWidth(tile);
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = tile.color;
    for (const [x, y] of inkedCells(tile)) context.fillRect(x * tile.cell, y * tile.cell, tile.cell, tile.cell);
  }
  tiles.set(key, canvas);
  return canvas;
};

export const useChart = (components: Parameters<typeof use>[0]) => {
  use(CanvasRenderer);
  use(components);
  const dark = useDarkMode();
  const chart = computed(() => chartTheme(dark.value ? 'dark' : 'light', paint));
  return { chart, theme: computed(() => chart.value.echarts) };
};
