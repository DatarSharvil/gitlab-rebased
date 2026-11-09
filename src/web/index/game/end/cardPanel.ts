// Ported from kit 2026-11-08: the card's art panel, the kit's imprint (game.js 988-1137).
import { rng } from '~/shared/seededRandom';
import type { ArchetypeKey } from '../../archetype';
import type { Blend, Op, Raster } from './drawList';

export interface ArchetypeLook {
  key: ArchetypeKey;
  role: string;
  desc: string;
  accent: string;
  ink: string;
  lab: string;
  labbg: string;
  tilt: number;
}

const DARK_LAB = { ink: '#0c0b12', lab: '#0c0b12', labbg: 'rgba(255,255,255,.62)' } as const;

const GUARDIAN: ArchetypeLook = {
  key: 'guardian',
  role: 'Guardian',
  desc: 'You review more than you write. Quality is your middle name.',
  accent: '#9fb6d6',
  ...DARK_LAB,
  tilt: -0.42,
};

export const LOOKS: readonly ArchetypeLook[] = [
  GUARDIAN,
  {
    key: 'mentor',
    role: 'Mentor',
    desc: 'Balanced between creating and guiding. A true team player.',
    accent: '#ffb347',
    ...DARK_LAB,
    tilt: 0.38,
  },
  {
    key: 'engine',
    role: 'Engine',
    desc: 'Unstoppable productivity. Code flows through your veins.',
    accent: '#ff6a3a',
    ...DARK_LAB,
    tilt: -0.18,
  },
  {
    key: 'pioneer',
    role: 'Pioneer',
    desc: 'You add more than you remove. Creating new worlds.',
    accent: '#ff5fa2',
    ...DARK_LAB,
    tilt: 0.5,
  },
  {
    key: 'refactorer',
    role: 'Refactorer',
    desc: 'Less is more. You make code better by making it smaller.',
    accent: '#d8f55a',
    ink: '#f4f1f8',
    lab: '#f4f1f8',
    labbg: 'rgba(21,20,27,.72)',
    tilt: -0.55,
  },
  {
    key: 'artisan',
    role: 'Artisan',
    desc: 'Balanced and thoughtful. Every line has purpose.',
    accent: '#c79bff',
    ...DARK_LAB,
    tilt: 0.28,
  },
];

export const lookOf = (key: ArchetypeKey): ArchetypeLook => LOOKS.find((look) => look.key === key) ?? GUARDIAN;

export interface CardPanelArgs {
  look: ArchetypeLook;
  ship: number[];
  rev: number[];
  budget: number;
}

export const cardPanelArgs = (look: ArchetypeLook, monthly: readonly number[], changes: number): CardPanelArgs => {
  const peak = Math.max(1, ...monthly);
  return {
    look,
    ship: monthly.map((value) => value / peak),
    rev: monthly.map((_, i) => (monthly[(i + 3) % 12] ?? 0) / peak),
    budget: Math.min(260, Math.max(96, changes)),
  };
};

const SIDE = 900;
const CP = 31;
const CC = 25;

const noiseRaster = (): Raster => {
  const data = new Uint8ClampedArray(160 * 160 * 4);
  const r = rng(99);
  for (let q = 0; q < data.length; q += 4) {
    const v = Math.floor(r() * 255);
    data[q] = data[q + 1] = data[q + 2] = v;
    data[q + 3] = 255;
  }
  return { width: 160, height: 160, data };
};

let noise: Raster | undefined;

export const grainTile = (): Raster => {
  noise ??= noiseRaster();
  return noise;
};

const whole = { x: 0, y: 0, w: SIDE, h: SIDE } as const;

const grain = (alpha: number, blend: Blend): Op => ({ kind: 'grain', raster: grainTile(), alpha, blend, ...whole });

const glow = (cx: number, cy: number, r: number, c0: string, c1: string): Op => ({
  kind: 'radial',
  cx,
  cy,
  r,
  stops: [
    [0, c0],
    [1, c1],
  ],
  ...whole,
});

const fill = (colour: string, x = 0, y = 0, w = SIDE, h = SIDE): Op => ({ kind: 'fill', colour, x, y, w, h });

const B4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

const guardianRaster = (): Raster => {
  const n = 150;
  const data = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const v = y / n;
      let t =
        0.5 +
        0.2 * Math.sin(u * 6.5 + v * 2) +
        0.12 * Math.sin(u * 17 - v * 4) +
        0.28 * (1 - Math.min(1, Math.hypot(u - 0.22, v - 0.18) * 1.5)) -
        0.18 * Math.max(0, u + v - 1.1);
      t = Math.max(0, Math.min(1, t));
      const light = t > ((B4[y & 3]?.[x & 3] ?? 0) + 0.5) / 16;
      const o = (y * n + x) * 4;
      data.set(light ? [0xec, 0xef, 0xf3, 255] : [0x4b, 0x52, 0x5c, 255], o);
    }
  }
  return { width: n, height: n, data };
};

const refactorerCode = (): Op[] => {
  const chars = '{}<>/;=()[]';
  const R = rng(77);
  const ops: Op[] = [];
  for (let y = 0; y < 30; y++) {
    for (let x = 0; x < 30; x++) {
      if (R() < 0.34) continue;
      const alpha = 0.1 + R() * 0.32;
      const colour = R() < 0.12 ? '#d8f55a' : '#c9cdf5';
      ops.push({
        kind: 'text',
        text: chars.charAt(Math.floor(R() * chars.length)),
        x: x * 30 + 4,
        y: y * 30 + 3 + 22 * 0.8,
        font: { family: 'mono', weight: 400, size: 22 },
        colour,
        spacing: 0,
        alpha,
      });
    }
  }
  return ops;
};

const sparkles = (): Op[] => {
  const R = rng(5);
  return Array.from({ length: 1400 }, () => {
    const a = 0.15 + R() * 0.7;
    return fill(`rgba(255,255,255,${a})`, R() * SIDE, R() * SIDE, 1 + R() * 2, 1 + R() * 2);
  });
};

const MATERIALS: Record<ArchetypeKey, () => Op[]> = {
  guardian: () => [{ kind: 'raster', raster: guardianRaster(), ...whole }, grain(0.35, 'overlay')],
  mentor: () => [
    {
      kind: 'linear',
      from: [0, 0],
      to: [SIDE, SIDE],
      stops: [
        [0, '#ffb347'],
        [0.5, '#ff4f9a'],
        [1, '#5b3cff'],
      ],
      ...whole,
    },
    glow(260, 200, 520, 'rgba(255,236,170,.65)', 'rgba(255,236,170,0)'),
    glow(820, 860, 520, 'rgba(14,6,40,.7)', 'rgba(14,6,40,0)'),
    grain(0.62, 'overlay'),
    grain(0.25, 'soft-light'),
  ],
  engine: () => [
    fill('#ff4a12'),
    ...(
      [
        [60, 820],
        [100, 780],
        [140, 740],
        [180, 700],
        [220, 660],
      ] as const
    ).map(([x, y]) => fill('#e03708', x, y, 40, 40)),
    { kind: 'disc', cx: 796, cy: 118, r: 26, colour: '#e03708' },
    fill('#e03708', 770, 186, 36, 36),
    fill('#e03708', 838, 150, 24, 24),
  ],
  pioneer: () => [
    fill('#2a0f3a'),
    glow(120, 140, 680, 'rgba(255,47,168,1)', 'rgba(255,47,168,0)'),
    glow(800, 100, 660, 'rgba(255,74,26,1)', 'rgba(255,74,26,0)'),
    glow(140, 860, 540, 'rgba(122,60,255,.9)', 'rgba(122,60,255,0)'),
    glow(700, 760, 360, 'rgba(12,4,28,.5)', 'rgba(12,4,28,0)'),
    glow(450, 420, 400, 'rgba(255,170,100,.4)', 'rgba(255,170,100,0)'),
    grain(0.62, 'overlay'),
    grain(0.25, 'soft-light'),
  ],
  refactorer: () => [fill('#15141b'), ...refactorerCode(), grain(0.28, 'overlay')],
  artisan: () => [
    {
      kind: 'linear',
      from: [0, SIDE],
      to: [SIDE, 0],
      stops: [
        [0, '#7be8ff'],
        [0.18, '#ff9ae6'],
        [0.36, '#ffe08a'],
        [0.52, '#8affc9'],
        [0.7, '#9d8cff'],
        [0.86, '#ff9ae6'],
        [1, '#7be8ff'],
      ],
      ...whole,
    },
    {
      kind: 'linear',
      from: [0, 0],
      to: [SIDE, 320],
      stops: [
        [0, 'rgba(255,255,255,0)'],
        [0.35, 'rgba(255,255,255,.55)'],
        [0.5, 'rgba(255,255,255,0)'],
        [0.75, 'rgba(255,255,255,.4)'],
        [1, 'rgba(255,255,255,0)'],
      ],
      ...whole,
    },
    ...sparkles(),
    grain(0.55, 'overlay'),
  ],
};

const materialCache = new Map<ArchetypeKey, Op[]>();

export const material = (key: ArchetypeKey): Op[] => {
  const cached = materialCache.get(key) ?? MATERIALS[key]();
  materialCache.set(key, cached);
  return cached;
};

type Cell = [number, number];

interface CellSet {
  put: (x: number, y: number) => void;
  del: (x: number, y: number) => void;
  has: (x: number, y: number) => boolean;
  list: () => Cell[];
}

const cellSet = (): CellSet => {
  const m = new Map<string, Cell>();
  return {
    put: (x, y) => {
      if (x < -13 || x > 13 || y < -13 || y > 13) return;
      m.set(`${x},${y}`, [x, y]);
    },
    del: (x, y) => {
      m.delete(`${x},${y}`);
    },
    has: (x, y) => m.has(`${x},${y}`),
    list: () => [...m.values()],
  };
};

const strokeTo = (S: CellSet, pts: readonly Cell[], r: number) => {
  for (let s = 0; s < pts.length - 1; s++) {
    const [ax, ay] = pts[s] ?? [0, 0];
    const [bx, by] = pts[s + 1] ?? [ax, ay];
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 4) + 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      for (let cx = Math.floor(x - r - 1); cx <= Math.ceil(x + r + 1); cx++) {
        for (let cy = Math.floor(y - r - 1); cy <= Math.ceil(y + r + 1); cy++) {
          if (Math.hypot(cx - x, cy - y) <= r) S.put(cx, cy);
        }
      }
    }
  }
};

const disc = (S: CellSet, x: number, y: number, r: number) => {
  for (let cx = Math.floor(x - r); cx <= Math.ceil(x + r); cx++) {
    for (let cy = Math.floor(y - r); cy <= Math.ceil(y + r); cy++) {
      if (Math.hypot(cx - x, cy - y) <= r) S.put(cx, cy);
    }
  }
};

const block = (S: CellSet, x0: number, y0: number, x1: number, y1: number) => {
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) S.put(x, y);
};

const scaled = (points: readonly Cell[], k: number): Cell[] => points.map(([x, y]) => [x * k, y * k]);

const SYMBOLS: Record<ArchetypeKey, (S: CellSet) => void> = {
  guardian: (S) => {
    const L = scaled(
      [
        [-6, -8],
        [-8.5, -6.5],
        [-8.5, -2],
        [-11, 0],
        [-8.5, 2],
        [-8.5, 6.5],
        [-6, 8],
      ],
      0.92,
    );
    strokeTo(S, L, 1.3);
    strokeTo(
      S,
      L.map(([x, y]) => [-x, y]),
      1.3,
    );
    disc(S, 0, 0, 3);
  },
  mentor: (S) => {
    const spark = (cx: number, cy: number, R: number, f: number) => {
      for (let x = -R; x <= R; x++) {
        for (let y = -R; y <= R; y++) {
          const ax = Math.abs(x);
          const ay = Math.abs(y);
          const arm = ax <= f * (1 - ay / R) + 0.4 || ay <= f * (1 - ax / R) + 0.4;
          const inside = ax + ay <= R * 1.05 || ax <= 0.5 || ay <= 0.5;
          if (arm && inside) S.put(cx + x, cy + y);
        }
      }
    };
    spark(-3, 3, 9, 2.2);
    spark(6, -6, 5, 1.4);
  },
  engine: (S) => {
    const pts: Cell[] = [];
    for (let i = 0; i <= 300; i++) {
      const t = (i / 300) * Math.PI * 2;
      const d = 1 + Math.sin(t) * Math.sin(t);
      pts.push([(10 * Math.cos(t)) / d, ((10 * Math.sin(t) * Math.cos(t)) / d) * 1.7]);
    }
    strokeTo(S, pts, 1.3);
  },
  pioneer: (S) => {
    for (let y = -11; y <= 5; y++) {
      const hw = y < -3 ? 4.6 * Math.sin((Math.PI * (y + 11.4)) / 16) : 4.6;
      for (let x = -6; x <= 6; x++) if (Math.abs(x) <= hw - 0.35) S.put(x, y);
    }
    for (let y = 0; y <= 7; y++) {
      const fw = 4.6 + y * 0.62;
      for (let x = -9; x <= 9; x++) {
        const ax = Math.abs(x);
        if (ax > 4.2 && ax <= fw && ax <= 4.6 + 0.62 * y) S.put(x, y);
      }
    }
    S.del(0, -5);
    for (let x = -2; x <= 2; x++) for (let y = -7; y <= -3; y++) if (Math.hypot(x, y + 5) <= 2.1) S.del(x, y);
    for (let y = 6; y <= 11; y++) {
      const f = Math.max(0, 2.6 * (1 - (y - 6) / 6));
      for (let x = -3; x <= 3; x++) if (Math.abs(x) <= f && (y + Math.abs(x)) % 2 === 0) S.put(x, y);
    }
  },
  refactorer: (S) => {
    strokeTo(
      S,
      [
        [-10, -6.5],
        [-4, 0],
        [-10, 6.5],
      ],
      1.35,
    );
    strokeTo(
      S,
      [
        [10, -6.5],
        [4, 0],
        [10, 6.5],
      ],
      1.35,
    );
    block(S, -1, -6, 1, 6);
  },
  artisan: (S) => {
    const k = 0.92;
    const P = scaled(
      [
        [-5, -8],
        [5, -8],
        [10, -3],
        [0, 10],
        [-10, -3],
        [-5, -8],
      ],
      k,
    );
    strokeTo(S, P, 0.95);
    strokeTo(
      S,
      [
        [-10 * k, -3 * k],
        [10 * k, -3 * k],
      ],
      0.9,
    );
    strokeTo(
      S,
      [
        [-3 * k, -3 * k],
        [0, 10 * k],
      ],
      0.85,
    );
    strokeTo(
      S,
      [
        [3 * k, -3 * k],
        [0, 10 * k],
      ],
      0.85,
    );
  },
};

type Kind = 'dot' | 'sq' | 'x' | 'none';

interface Slot {
  c: Cell;
  act: number;
  main: boolean;
  big: 'sq' | 'x';
  kind: Kind;
}

const cellsOf = ([x, y]: Cell, kind: Kind): Cell[] => {
  if (kind === 'dot') return [[x, y]];
  if (kind === 'sq')
    return [
      [x, y],
      [x + 1, y],
      [x, y + 1],
      [x + 1, y + 1],
    ];
  if (kind === 'x')
    return [
      [x, y],
      [x - 1, y - 1],
      [x + 1, y - 1],
      [x - 1, y + 1],
      [x + 1, y + 1],
    ];
  return [];
};

const SIZE: Record<Kind, number> = { sq: 4, x: 5, dot: 1, none: 0 };

const buildRing = (S: CellSet, { look, ship, rev }: CardPanelArgs, budget: number): Cell[] => {
  const tilt = look.tilt;
  const rx = 12.8;
  const ry = 7.4;
  const N = 24;
  const used = new Set<string>();
  const out: Cell[] = [];
  const pos = (a: number, sc: number): Cell => {
    const ex = rx * sc * Math.cos(a);
    const ey = ry * sc * Math.sin(a);
    return [
      Math.round(ex * Math.cos(tilt) - ey * Math.sin(tilt)),
      Math.round(ex * Math.sin(tilt) + ey * Math.cos(tilt)),
    ];
  };
  const slots: Slot[] = [];
  for (let i = 0; i < N; i++) {
    const m = Math.floor(i / 2);
    const main = i % 2 === 0;
    const sh = ship[m] ?? 0;
    const rv = rev[m] ?? 0;
    const act = Math.max(sh, rv);
    const big = sh >= rv ? 'sq' : 'x';
    slots.push({
      c: pos((i / N) * Math.PI * 2, 1),
      act: act + (main ? 0.3 : 0),
      main,
      big,
      kind: main ? (act < 0.12 ? 'dot' : big) : act > 0.2 ? 'dot' : 'none',
    });
  }
  const total = () => slots.reduce((t, s) => t + SIZE[s.kind], 0);
  const order = slots.slice().sort((a, b) => b.act - a.act);
  const quietFirst = order.slice().reverse();
  for (const s of quietFirst) if (total() > budget && !s.main && s.kind !== 'none') s.kind = 'none';
  for (const s of quietFirst) if (total() > budget && s.kind !== 'dot' && s.kind !== 'none') s.kind = 'dot';
  for (const s of quietFirst) if (total() > budget && s.kind === 'dot') s.kind = 'none';
  for (const s of order) if (total() + 3 <= budget && s.kind === 'dot') s.kind = s.big;
  for (const s of order) if (total() + 4 <= budget && s.kind === 'none') s.kind = s.big;
  const free = ([x, y]: Cell) => x >= -13 && x <= 13 && y >= -13 && y <= 13 && !S.has(x, y) && !used.has(`${x},${y}`);
  const take = (c: Cell) => {
    used.add(`${c[0]},${c[1]}`);
    out.push(c);
  };
  let t = 0;
  for (const s of order) {
    let cs = cellsOf(s.c, s.kind);
    if (!cs.length) continue;
    if (!cs.every(free)) {
      cs = cellsOf(s.c, 'dot');
      if (!cs.every(free)) continue;
    }
    cs.forEach(take);
    t += cs.length;
  }
  const sc = [1.1, 0.88, 1.2, 0.78, 1.3, 0.7];
  for (let si = 0; si < sc.length && t < budget; si++) {
    for (let ai = 0; ai < 48 && t < budget; ai++) {
      const c = pos(((ai + 0.5) / 48) * Math.PI * 2, sc[si] ?? 1);
      if (free(c)) {
        take(c);
        t++;
      }
    }
  }
  return out;
};

export interface CardPanelCell {
  gx: number;
  gy: number;
  ring: boolean;
}

export const cardPanelCells = (args: CardPanelArgs): CardPanelCell[] => {
  const S = cellSet();
  SYMBOLS[args.look.key](S);
  const symbol = S.list();
  const ring = buildRing(S, args, args.budget - symbol.length);
  return [...symbol.map(([gx, gy]) => ({ gx, gy, ring: false })), ...ring.map(([gx, gy]) => ({ gx, gy, ring: true }))];
};

export const cardPanel = (x: number, y: number, size: number, args: CardPanelArgs): Op => ({
  kind: 'group',
  x,
  y,
  scale: size / SIDE,
  ops: [
    ...material(args.look.key),
    ...cardPanelCells(args).map(({ gx, gy, ring }): Op => {
      const cz = ring ? CC * 0.62 : CC;
      return fill(
        ring ? args.look.ink : args.look.accent,
        Math.round(450 + gx * CP - cz / 2),
        Math.round(450 + gy * CP - cz / 2),
        Math.round(cz),
        Math.round(cz),
      );
    }),
  ],
});
