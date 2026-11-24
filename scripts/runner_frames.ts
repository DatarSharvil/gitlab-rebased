// Usage: pnpm tsx scripts/runner_frames.ts
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SHEET = resolve('scripts/runner_sheet.json');
const OUT = resolve('src/web/index/game/runnerFrames.ts');

interface Drawn {
  rows: string[];
  visor: { x: number; y: number };
}

interface Sheet {
  palette: Record<string, string>;
  frames: Record<'idle' | 'run' | 'jump' | 'double' | 'glide', Drawn[]>;
}

const sheet = JSON.parse(readFileSync(SHEET, 'utf8')) as Sheet;

const SETS: Record<string, [keyof Sheet['frames'], number][]> = {
  idle: [0, 1, 2, 3, 4, 5].map((i) => ['idle', i]),
  run: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ['run', i]),
  rise: [['jump', 2]],
  top: [['jump', 3]],
  fall: [['jump', 4]],
  land: [['jump', 5]],
  spin: [1, 2, 3, 4, 5].map((i) => ['double', i]),
  glide: [2, 3, 2, 4].map((i) => ['glide', i]),
};
const CENTRED = ['spin', 'glide'];

const AS_TAIL: Record<string, string> = { g: 'T', f: 'U', G: 'u', d: 'x', e: 'X', q: 'Q', K: 'Q' };
const TAIL = new Set(Object.values(AS_TAIL));
const TAIL_SEED = new Set(['g', 'f']);
const BODY_REACH = 0.3;
const INK = '#ff00ff';

const PALETTE: Record<string, string> = {
  ...sheet.palette,
  ...Object.fromEntries(Object.entries(AS_TAIL).map(([from, to]) => [to, sheet.palette[from] ?? INK])),
  Y: sheet.palette.o ?? INK,
};

type Grid = Map<string, string>;

const xy = (key: string) => key.split(',').map(Number) as [number, number];

const around = (key: string) => {
  const [x, y] = xy(key);
  return [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => `${x + dx},${y + dy}`)).filter((k) => k !== key);
};

const gridOf = ({ rows }: Drawn): Grid => {
  const grid: Grid = new Map();
  rows.forEach((row, y) => {
    [...row].forEach((letter, x) => {
      if (letter !== '.') grid.set(`${x},${y}`, letter);
    });
  });
  return grid;
};

const tailed = (grid: Grid, { rows, visor }: Drawn, turning: boolean): Grid => {
  const wall = turning ? Number.POSITIVE_INFINITY : visor.x - Math.round(rows.length * BODY_REACH);
  const fur = (key: string) => AS_TAIL[grid.get(key) ?? ''] !== undefined && xy(key)[0] < wall;
  const seed = [...grid.keys()]
    .filter((key) => TAIL_SEED.has(grid.get(key) ?? '') && fur(key) && xy(key)[1] > visor.y + 4)
    .sort((a, b) => xy(a)[0] - xy(b)[0])[0];
  if (!seed) return grid;
  const out: Grid = new Map(grid);
  const part = [seed];
  const seen = new Set(part);
  for (let i = 0; i < part.length; i++) {
    const key = part[i] as string;
    out.set(key, AS_TAIL[grid.get(key) ?? ''] ?? INK);
    for (const near of around(key)) {
      if (seen.has(near) || !fur(near)) continue;
      seen.add(near);
      part.push(near);
    }
  }
  return out;
};

const outlined = (grid: Grid): Grid => {
  const out: Grid = new Map(grid);
  for (const [key, letter] of grid) {
    if (letter === 'o') continue;
    for (const near of around(key)) if (!grid.has(near)) out.set(near, 'o');
  }
  for (const [key, letter] of out) {
    if (letter !== 'o') continue;
    const body = around(key).some((near) => {
      const l = out.get(near);
      return l !== undefined && l !== 'o' && l !== 'Y' && !TAIL.has(l);
    });
    if (!body) out.set(key, 'Y');
  }
  return out;
};

interface Placed {
  grid: Grid;
  visor: { x: number; y: number };
  bottom: number;
  centred: boolean;
}

const placed = (drawn: Drawn, centred: boolean, turning: boolean): Placed => {
  const grid = outlined(tailed(gridOf(drawn), drawn, turning));
  return { grid, visor: drawn.visor, centred, bottom: Math.max(...[...grid.keys()].map((key) => xy(key)[1])) };
};

const sets = Object.fromEntries(
  Object.entries(SETS).map(([name, picks]) => [
    name,
    picks.map(([strip, i]) => {
      const drawn = sheet.frames[strip][i];
      if (!drawn) throw new Error(`The sheet has no ${strip} ${i}`);
      return placed(drawn, CENTRED.includes(name), name === 'spin');
    }),
  ]),
);

const stand = sets.idle?.[0];
if (!stand) throw new Error('The sheet has no idle frame');
const feet = [...stand.grid.keys()].map(xy).filter(([, y]) => y >= stand.bottom - 2);
const middle = Math.round((Math.min(...feet.map(([x]) => x)) + Math.max(...feet.map(([x]) => x))) / 2);
const lead = stand.visor.x - middle;
const all = Object.values(sets).flat();
const span = (grid: Grid) => {
  const xs = [...grid.keys()].map((key) => xy(key)[0]);
  return [Math.min(...xs), Math.max(...xs)] as const;
};
const reach = Math.max(
  ...all.flatMap(({ grid, visor, centred }) =>
    centred
      ? [Math.ceil((span(grid)[1] - span(grid)[0] + 1) / 2)]
      : [...grid.keys()].map((key) => Math.abs(xy(key)[0] - visor.x + lead) + 1),
  ),
);
const SW = reach * 2;
const SH = stand.bottom - Math.min(...[...stand.grid.keys()].map((key) => xy(key)[1])) + 1;
const visor = { x: SW / 2 + lead, y: SH - 1 - (stand.bottom - stand.visor.y) };

const frameOf = ({ grid, visor: at, bottom, centred }: Placed) => {
  const [left, right] = span(grid);
  const dx = centred ? SW / 2 - Math.ceil((left + right) / 2) : visor.x - at.x;
  const dy = SH - 1 - bottom;
  const top = Math.min(...[...grid.keys()].map((key) => xy(key)[1])) + dy;
  const rows: string[] = [];
  for (let r = top; r < SH; r++) {
    let line = '';
    for (let c = 0; c < SW; c++) line += grid.get(`${c - dx},${r - dy}`) ?? '.';
    rows.push(line);
  }
  return { top, rows };
};

const frame = ({ top, rows }: { top: number; rows: string[] }) =>
  `    { top: ${top}, rows: [\n${rows.map((row) => `      '${row}',`).join('\n')}\n    ] },`;

const source = `// Generated by scripts/runner_frames.ts from scripts/runner_sheet.json, the runner's sprite strips.
export interface RunnerFrame {
  top: number;
  rows: readonly string[];
}

export const RUNNER_BOX = { w: ${SW}, h: ${SH} } as const;

export const VISOR = { x: ${visor.x}, y: ${visor.y} } as const;

export const RUNNER_PALETTE: Readonly<Record<string, string>> = {
${Object.entries(PALETTE)
  .filter(([letter]) => letter !== 'O')
  .map(([letter, hex]) => `  ${letter}: '${hex}',`)
  .join('\n')}
};

export const RUNNER_FRAMES = {
${Object.entries(sets)
  .map(([name, frames]) => `  ${name}: [\n${frames.map((f) => frame(frameOf(f))).join('\n')}\n  ],`)
  .join('\n')}
} as const satisfies Record<string, readonly RunnerFrame[]>;
`;

writeFileSync(OUT, source);
spawnSync('pnpm', ['exec', 'biome', 'format', '--write', OUT], { stdio: 'inherit' });
console.log(`Wrote ${OUT}: box ${SW}x${SH}, visor at ${visor.x},${visor.y}`);
