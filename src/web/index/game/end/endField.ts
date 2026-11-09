// Ported from kit 2026-11-08: the end screen's grid shimmer over a smoke field (game.js 1313-1319).
import { bay, fbm } from '../kitDither';
import { clamp } from '../kitPalette';

export const endFieldLayers = (w: number, h: number): number[][] => {
  const layers: number[][] = Array.from({ length: 8 }, () => []);
  for (let y = 0; y < h; y += 4) {
    for (let x = 0; x < w; x += 4) {
      const n = 0.6 * fbm(x / 420 + 2.1, y / 240 + 7.3) + 0.4 * fbm(x / 160 + 5, y / 90 + 1.5);
      const l = Math.floor(clamp((n - 0.36) * 2.4) * 7.999);
      if (l <= 0 || bay(x >> 2, y >> 2) > l / 7) continue;
      layers[l]?.push(x, y);
    }
  }
  return layers;
};

export const paintEndField = (canvas: HTMLCanvasElement, w: number, h: number) => {
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) return;
  g.fillStyle = '#050408';
  g.fillRect(0, 0, w, h);
  endFieldLayers(w, h).forEach((points, l) => {
    if (l === 0 || !points.length) return;
    g.fillStyle = `rgba(247,247,245,${(0.03 + 0.09 * (l / 7)).toFixed(3)})`;
    for (let i = 0; i < points.length; i += 2) g.fillRect(points[i] ?? 0, points[i + 1] ?? 0, 2, 2);
  });
};
