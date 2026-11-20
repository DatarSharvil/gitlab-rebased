// Usage: pnpm tsx scripts/runner_frames.ts <runner v1 handoff>/sprites/graphite_lilac/frames.json
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const OUT = resolve('src/web/index/game/runnerFrames.ts');
const SW = 24;
const SH = 32;
const COL_SHIFT = 2;
const TAIL_MAX_COL = 4;

type Cell = [row: number, col: number, hex: string];

interface Handoff {
  colorway: string;
  idle: Cell[][];
  run: Cell[][];
  jump: Cell[][];
}

const ROLE: Record<string, string> = {
  '#0c0a1e': 'o',
  '#120f26': 'f',
  '#ffe27a': 'V',
  '#e8c870': 'v',
  '#c8962a': 'w',
  '#fffbe8': 'W',
  '#241418': 'n',
  '#e0a060': 'E',
  '#c8762f': 'e',
  '#a85c25': 'r',
  '#f8f0de': 'K',
  '#f2e8d4': 'k',
  '#d4c4a4': 'q',
  '#efe4d0': 'Q',
  '#e8b878': 'j',
  '#b8a890': 'J',
  '#e0944a': 'U',
  '#a8602a': 'u',
  '#8c4c22': 'x',
  '#b46a2a': 'X',
  '#7e7c8d': 'H',
  '#676579': 'I',
  '#4a4860': 'h',
  '#3a384b': 'g',
  '#5a586e': 'S',
  '#3a3852': 's',
  '#2d2c40': 'd',
  '#646277': 'A',
  '#46445c': 'a',
  '#3a394b': 'b',
  '#525164': 'F',
  '#313046': 'G',
  '#262537': 'D',
  '#9a86d8': 'Z',
  '#7464a2': 'z',
  '#494755': 'B',
  '#262435': 'M',
  '#1e1c29': 'N',
  '#42404c': 'O',
  '#222030': 'R',
  '#1b1925': 'm',
};

const PLACED: Record<string, string> = {
  T: '#c8762f',
  P: '#f8f0de',
  p: '#d4c4a4',
  C: '#9a86d8',
  L: '#9a86d8',
  Y: '#0c0a1e',
};

const LENS = new Set(['f', 'V', 'v', 'w', 'W']);
const BODY_ROWS = 9;
const TAIL_TONES = new Set(['e', 'T', 'U', 'u', 'x', 'X']);
const TAIL = new Set(['T', 'U', 'u', 'x', 'X', 'P', 'Q', 'p', 'j']);

const grid = (cells: Cell[]) => {
  const map = new Map<string, string>();
  for (const [row, col, hex] of cells) {
    const letter = ROLE[hex];
    if (!letter) throw new Error(`No role for ${hex} at row ${row}, column ${col}`);
    map.set(`${row},${col}`, letter);
  }
  return map;
};

const hood = (map: Map<string, string>) => {
  const cells = [...map].filter(([, letter]) => letter === 'H').map(([key]) => key.split(',').map(Number));
  const row = Math.min(...cells.map(([r = 0]) => r));
  const col = Math.min(...cells.filter(([r]) => r === row).map(([, c = 0]) => c));
  return { row, col };
};

// The handoff's frames.json crops the ear tips in rise and top; runner_v1.py draws the same ears in every frame.
const restoreEars = (map: Map<string, string>, from: Map<string, string>) => {
  const at = hood(map);
  const ref = hood(from);
  for (const key of [...map.keys()]) if (Number(key.split(',')[0]) < at.row) map.delete(key);
  for (const [key, letter] of from) {
    const [row = 0, col = 0] = key.split(',').map(Number);
    if (row < ref.row) map.set(`${row - ref.row + at.row},${col - ref.col + at.col}`, letter);
  }
};

const outlineTail = (map: Map<string, string>) => {
  for (const [key, letter] of map) {
    if (letter !== 'o') continue;
    const [row = 0, col = 0] = key.split(',').map(Number);
    const near = [-1, 0, 1].flatMap((dr) => [-1, 0, 1].map((dc) => map.get(`${row + dr},${col + dc}`)));
    const tail = near.some((l) => l && TAIL.has(l));
    const body = near.some((l) => l && l !== 'o' && l !== 'Y' && !TAIL.has(l));
    if (tail && !body) map.set(key, 'Y');
  }
};

const place = (cells: Cell[], ears: Map<string, string>) => {
  const map = grid(cells);
  restoreEars(map, ears);
  const at = (row: number, col: number) => map.get(`${row},${col}`);
  for (const [key, letter] of map) {
    const col = Number(key.split(',')[1]);
    if (col > TAIL_MAX_COL) continue;
    if (letter === 'e') map.set(key, 'T');
    if (letter === 'K') map.set(key, 'P');
    if (letter === 'q') map.set(key, 'p');
  }
  const queue = [...map].filter(([, letter]) => letter === 'T').map(([key]) => key);
  for (const key of queue) {
    const [row = 0, col = 0] = key.split(',').map(Number);
    for (const next of [`${row - 1},${col}`, `${row + 1},${col}`, `${row},${col - 1}`, `${row},${col + 1}`]) {
      const letter = map.get(next);
      if (!letter || !TAIL_TONES.has(letter) || queue.includes(next)) continue;
      if (letter === 'e') map.set(next, 'T');
      queue.push(next);
    }
  }
  outlineTail(map);
  const accent: [number, number][] = [];
  for (const [key, letter] of map) {
    if (letter !== 'Z') continue;
    const [row = 0, col = 0] = key.split(',').map(Number);
    const side = [at(row, col - 1), at(row, col + 1)];
    if (side.some((l) => l && LENS.has(l))) continue;
    accent.push([row, col]);
  }
  const top = Math.min(...accent.map(([row]) => row));
  const torso = accent.filter(([row]) => row <= top + BODY_ROWS);
  const body = new Set(torso.map(([row, col]) => `${row},${col}`));
  for (const [row, col] of torso) {
    const beside = body.has(`${row},${col - 1}`) || body.has(`${row},${col + 1}`);
    map.set(`${row},${col}`, row === top || beside ? 'C' : 'L');
  }
  return map;
};

const rows = (map: Map<string, string>, airborne: boolean) => {
  const keys = [...map.keys()].map((key) => key.split(',').map(Number) as [number, number]);
  const bottom = Math.max(...keys.map(([row]) => row));
  const rowShift = airborne ? SH - 1 - bottom : -1;
  const top = Math.min(...keys.map(([row]) => row)) + rowShift;
  const lines: string[] = [];
  for (let r = top; r < SH; r++) {
    let line = '';
    for (let q = 0; q < SW; q++) line += map.get(`${r - rowShift},${q - COL_SHIFT}`) ?? '.';
    lines.push(line);
  }
  return { top, rows: lines };
};

const path = process.argv[2];
if (!path) throw new Error('Pass the path to the handoff’s sprites/graphite_lilac/frames.json');
const handoff = JSON.parse(readFileSync(path, 'utf8')) as Handoff;
if (handoff.colorway !== 'graphite_lilac') throw new Error(`Expected graphite_lilac, got ${handoff.colorway}`);

const [, , rise, top, fall, land] = handoff.jump;
if (!rise || !top || !fall || !land) throw new Error('Expected six jump frames');

const [still] = handoff.idle;
if (!still) throw new Error('Expected idle frames');
const ears = grid(still);

const sets = {
  idle: handoff.idle.map((cells) => rows(place(cells, ears), false)),
  run: handoff.run.map((cells) => rows(place(cells, ears), false)),
  rise: [rows(place(rise, ears), true)],
  top: [rows(place(top, ears), true)],
  fall: [rows(place(fall, ears), true)],
  land: [rows(place(land, ears), false)],
};

const palette = Object.fromEntries([
  ...Object.entries(ROLE).map(([hex, letter]) => [letter, hex]),
  ...Object.entries(PLACED),
]);

const frame = ({ top, rows }: { top: number; rows: string[] }) =>
  `    { top: ${top}, rows: [\n${rows.map((row) => `      '${row}',`).join('\n')}\n    ] },`;

const source = `// Generated by scripts/runner_frames.ts from the runner v1 handoff, graphite and lilac.
export interface RunnerFrame {
  top: number;
  rows: readonly string[];
}

export const RUNNER_PALETTE: Readonly<Record<string, string>> = {
${Object.entries(palette)
  .map(([letter, hex]) => `  ${letter}: '${hex}',`)
  .join('\n')}
};

export const RUNNER_FRAMES = {
${Object.entries(sets)
  .map(([name, frames]) => `  ${name}: [\n${frames.map(frame).join('\n')}\n  ],`)
  .join('\n')}
} as const satisfies Record<string, readonly RunnerFrame[]>;
`;

writeFileSync(OUT, source);
spawnSync('pnpm', ['exec', 'biome', 'format', '--write', OUT], { stdio: 'inherit' });
console.log(`Wrote ${OUT}`);
