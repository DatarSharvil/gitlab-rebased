// Usage: pnpm tsx scripts/runner_sheet.ts <folder holding idle.png, run.png, jump.png, double.png and glide.png>
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const OUT = resolve('scripts/runner_sheet.json');
const TALL = Number(process.env.RUNNER_TALL ?? 36);
const SOLID = 128;
const BODY = 2000;
const HOLE = 150;
const STRIPS = { idle: 6, run: 8, jump: 6, double: 6, glide: 6 } as const;
const SCALE: Record<string, number> = { idle: 1, run: 1.35, jump: 1.15, double: 1.3, glide: 1.4 };
const PATCHED = ['jump'];

const PALETTE: Record<string, string> = {
  o: '#0d0a12',
  M: '#27222c',
  N: '#352e3b',
  n: '#4a3d57',
  e: '#45282a',
  d: '#5a3837',
  G: '#7c4a3b',
  f: '#9a634c',
  g: '#c48564',
  q: '#e6bfa1',
  K: '#f4d6ba',
  R: '#521c1e',
  r: '#6e2425',
  c: '#8c2727',
  C: '#a62826',
  p: '#b03818',
  P: '#e95f21',
  O: '#fc5a17',
  L: '#fdb48e',
  Z: '#4a3d6b',
  z: '#876898',
  l: '#c9b4ea',
  i: '#f1e6ff',
  V: '#fdfafd',
};
const WEIGHT: Record<string, number> = { V: 2.2, i: 2, l: 1.3, L: 2.2, z: 1.3, p: 1.5 };
const BOOT: Record<string, string> = { O: 'B', P: 'B', p: 'b', L: 'B' };
const SCARF = 'CcrR';
const PUFF = 24;
const EXTRA: Record<string, string> = { B: '#e2491a', b: '#8a2a1c' };

type Rgb = [number, number, number];

interface Crop {
  w: number;
  h: number;
  rgba: number[];
  holes: number[];
}

const rgbOf = (hex: string): Rgb => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];
const SWATCHES = Object.entries(PALETTE).map(([k, hex]) => ({ k, rgb: rgbOf(hex) }));
const DARK = rgbOf(PALETTE.M ?? '#000000');

const letterOf = ([r, g, b]: Rgb) => {
  let best = 'o';
  let near = Number.POSITIVE_INFINITY;
  for (const { k, rgb } of SWATCHES) {
    const d = (r - rgb[0]) ** 2 * 2 + (g - rgb[1]) ** 2 * 4 + (b - rgb[2]) ** 2 * 3;
    if (d < near) {
      near = d;
      best = k;
    }
  }
  return best;
};

const crops = async (folder: string) => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const found: Record<string, Crop[]> = {};
  for (const name of Object.keys(STRIPS)) {
    const png = readFileSync(resolve(folder, `${name}.png`)).toString('base64');
    await page.setContent(`<img id="sheet" src="data:image/png;base64,${png}">`);
    await page.waitForFunction(`document.getElementById('sheet').complete`);
    found[name] = (await page.evaluate(`(() => {
      const solid = ${SOLID};
      const fill = ${PATCHED.includes(name) ? JSON.stringify(DARK) : 'null'};
      const img = document.getElementById('sheet');
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const g = canvas.getContext('2d');
      g.drawImage(img, 0, 0);
      const W = canvas.width;
      const H = canvas.height;
      const px = g.getImageData(0, 0, W, H).data;
      const label = new Int32Array(W * H);
      const boxes = [];
      for (let start = 0; start < W * H; start++) {
        if (label[start] || px[start * 4 + 3] < solid) continue;
        const id = boxes.length + 1;
        const box = { id, minx: W, maxx: 0, miny: H, maxy: 0, n: 0 };
        const stack = [start];
        label[start] = id;
        while (stack.length) {
          const j = stack.pop();
          const x = j % W;
          const y = (j - x) / W;
          box.n++;
          box.minx = Math.min(box.minx, x);
          box.maxx = Math.max(box.maxx, x);
          box.miny = Math.min(box.miny, y);
          box.maxy = Math.max(box.maxy, y);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            const k = ny * W + nx;
            if (label[k] || px[k * 4 + 3] < solid) continue;
            label[k] = id;
            stack.push(k);
          }
        }
        boxes.push(box);
      }
      const bodies = [];
      for (const b of boxes.filter((b) => b.n > ${BODY}).sort((a, b) => a.minx - b.minx)) {
        const last = bodies[bodies.length - 1];
        const shared = last ? Math.min(last.maxx, b.maxx) - Math.max(last.minx, b.minx) : 0;
        if (last && shared > (b.maxx - b.minx) / 2) {
          if (b.n > last.n) bodies[bodies.length - 1] = b;
        } else bodies.push(b);
      }
      return bodies.map((b) => {
          const w = b.maxx - b.minx + 1;
          const h = b.maxy - b.miny + 1;
          const rgba = new Array(w * h * 4).fill(0);
          const open = new Uint8Array(w * h);
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
              const from = (y + b.miny) * W + x + b.minx;
              if (label[from] !== b.id) continue;
              open[y * w + x] = 1;
              for (let c = 0; c < 3; c++) rgba[(y * w + x) * 4 + c] = px[from * 4 + c];
              rgba[(y * w + x) * 4 + 3] = 255;
            }
          const holes = [];
          for (let start = 0; start < w * h; start++) {
            if (open[start]) continue;
            const part = [start];
            open[start] = 2;
            let edge = false;
            for (let i = 0; i < part.length; i++) {
              const x = part[i] % w;
              const y = (part[i] - x) / w;
              if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
              for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = x + dx;
                const ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                const k = ny * w + nx;
                if (open[k]) continue;
                open[k] = 2;
                part.push(k);
              }
            }
            if (edge || part.length < ${HOLE}) continue;
            holes.push(part.length);
            if (fill) for (const k of part) rgba.splice(k * 4, 4, fill[0], fill[1], fill[2], 255);
          }
          return { w, h, rgba, holes };
        });
    })()`)) as Crop[];
  }
  await browser.close();
  return found;
};

type Grid = string[][];

const gridOf = (f: Crop, F: number): Grid => {
  const w = Math.round(f.w * F);
  const h = Math.round(f.h * F);
  const grid: Grid = Array.from({ length: h }, () => Array<string>(w).fill('.'));
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x0 = Math.floor(i / F);
      const x1 = Math.min(f.w, Math.max(x0 + 1, Math.floor((i + 1) / F)));
      const y0 = Math.floor(j / F);
      const y1 = Math.min(f.h, Math.max(y0 + 1, Math.floor((j + 1) / F)));
      let total = 0;
      let filled = 0;
      const votes = new Map<string, number>();
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          total++;
          const at = (y * f.w + x) * 4;
          if (!f.rgba[at + 3]) continue;
          filled++;
          const k = letterOf([f.rgba[at] ?? 0, f.rgba[at + 1] ?? 0, f.rgba[at + 2] ?? 0]);
          votes.set(k, (votes.get(k) ?? 0) + (WEIGHT[k] ?? 1));
        }
      if (!total || filled / total < 0.5) continue;
      let k = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'o';
      if (j >= h * 0.88) k = BOOT[k] ?? k;
      (grid[j] as string[])[i] = k;
    }
  return grid;
};

const partsOf = (grid: Grid, letters: string) => {
  const seen = new Set<string>();
  const parts: [number, number][][] = [];
  grid.forEach((row, y) => {
    row.forEach((k, x) => {
      if (!letters.includes(k) || seen.has(`${x},${y}`)) return;
      const part: [number, number][] = [[x, y]];
      seen.add(`${x},${y}`);
      for (let i = 0; i < part.length; i++) {
        const [px, py] = part[i] as [number, number];
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const key = `${px + dx},${py + dy}`;
            if (!letters.includes(grid[py + dy]?.[px + dx] ?? '.') || seen.has(key)) continue;
            seen.add(key);
            part.push([px + dx, py + dy]);
          }
      }
      parts.push(part);
    });
  });
  return parts.sort((a, b) => b.length - a.length);
};

const withVisor = (grid: Grid, name: string) => {
  for (const part of partsOf(grid, 'Vil'))
    if (part.length > PUFF) for (const [x, y] of part) (grid[y] as string[])[x] = '.';
  for (const part of partsOf(grid, `${Object.keys(PALETTE).join('')}Bb`).slice(1))
    for (const [x, y] of part) (grid[y] as string[])[x] = '.';
  while (grid.length && grid[grid.length - 1]?.every((k) => k === '.')) grid.pop();
  const [lens] = partsOf(grid, 'V');
  if (!lens) throw new Error(`${name} has no visor`);
  const rows = new Map<number, number>();
  for (const [, y] of lens) rows.set(y, (rows.get(y) ?? 0) + 1);
  const line = [...rows].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const keep = new Set(lens.filter(([, y]) => y === line).map(([x]) => x));
  grid.forEach((row, y) => {
    row.forEach((k, x) => {
      if (k !== 'V') return;
      if (y === line && keep.has(x)) return;
      row[x] = lens.some(([lx, ly]) => lx === x && ly === y) ? 'l' : y < grid.length * 0.45 ? 'L' : 'i';
    });
  });
  for (const part of partsOf(grid, SCARF).slice(1)) {
    const middle = part.reduce((sum, [, y]) => sum + y, 0) / part.length;
    const [light, dark] = middle < line ? 'Pp' : middle > grid.length * 0.8 ? 'Bb' : 'de';
    for (const [x, y] of part) (grid[y] as string[])[x] = (grid[y]?.[x] === 'C' ? light : dark) ?? 'o';
  }
  return { rows: grid.map((row) => row.join('')), visor: { x: Math.max(...keep), y: line } };
};

const folder = process.argv[2];
if (!folder) throw new Error('Pass the folder holding idle.png, run.png, jump.png, double.png and glide.png');
const strips = await crops(folder);
for (const [name, want] of Object.entries(STRIPS)) {
  const list = strips[name] ?? [];
  console.log(name, list.map((f) => `${f.w}x${f.h}${f.holes.length ? ` holes ${f.holes.join('+')}` : ''}`).join(' '));
  if (list.length !== want) throw new Error(`Expected ${want} ${name} sprites, found ${list.length}`);
}

const F = TALL / Math.max(...(strips.idle ?? []).map((f) => f.h));
const frames = Object.fromEntries(
  Object.entries(strips).map(([name, list]) => [
    name,
    list.map((f, i) => withVisor(gridOf(f, F * (SCALE[name] ?? 1)), `${name} ${i}`)),
  ]),
);

writeFileSync(OUT, `${JSON.stringify({ palette: { ...PALETTE, ...EXTRA }, frames }, null, 1)}\n`);
spawnSync('pnpm', ['exec', 'biome', 'format', '--write', OUT], { stdio: 'inherit' });
console.log(`Wrote ${OUT}, the tallest idle frame ${TALL} rows`);
