import { describe, expect, it } from 'vitest';
import { hexRGB } from '../../components/hex';
import { createPlay, type Play } from './engine';
import { boot } from './levels/boot';
import { driven } from './playLevel';
import { COLLAR, cellsOf, collarOrder, FUR, LENS, litCount, type Pose, pose, SC, sprPx, TAIL } from './runner';
import { RUNNER_FRAMES } from './runnerFrames';

const still = { air: 0, vx: 0, vy: 0, walk: 0, land: 0, glide: false };

const ORANGE_HUE = (hex: string) => {
  const [r, g, b] = hexRGB(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max !== r || max === min) return false;
  const hue = (60 * (g - b)) / (max - min);
  return hue >= 10 && hue < 37 && (max - min) / max > 0.35;
};

const luma = (hex: string) => {
  const [r, g, b] = hexRGB(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const everyPose = (): Pose[] =>
  (Object.keys(RUNNER_FRAMES) as (keyof typeof RUNNER_FRAMES)[]).flatMap((set) =>
    RUNNER_FRAMES[set].map((_, i) => ({ set, i })),
  );

describe('the runner frame picker', () => {
  it('cycles the four idle frames every 220 ms', () => {
    expect([0, 0.22, 0.44, 0.66, 0.88].map((T) => pose(still, T + 0.01))).toEqual([
      { set: 'idle', i: 0 },
      { set: 'idle', i: 1 },
      { set: 'idle', i: 2 },
      { set: 'idle', i: 3 },
      { set: 'idle', i: 0 },
    ]);
  });

  it('cycles the eight run frames every 90 ms of running', () => {
    const running = (walk: number) => pose({ ...still, vx: 92, walk }, 0);
    expect(running(0.005)).toEqual({ set: 'run', i: 0 });
    expect(running(0.095)).toEqual({ set: 'run', i: 1 });
    expect(running(0.725)).toEqual({ set: 'run', i: 0 });
  });

  it('rises, tops out and falls by vertical speed', () => {
    expect(pose({ ...still, air: 1, vy: -150 }, 0).set).toBe('rise');
    expect(pose({ ...still, air: 1, vy: 10 }, 0).set).toBe('top');
    expect(pose({ ...still, air: 1, vy: 150 }, 0).set).toBe('fall');
  });

  it('holds the land frame just after touchdown', () => {
    expect(pose({ ...still, land: 0.05, vx: 92 }, 0).set).toBe('land');
  });

  it('glides on the top frame', () => {
    expect(pose({ ...still, air: 1, vy: 34, glide: true }, 0).set).toBe('top');
  });

  it('shows land once it comes down from a jump', () => {
    const play = createPlay(boot({ id: 'boot', name: 'Boot' }));
    driven(play, () => ({}), 1.3);
    driven(play, (now) => ({ jump: now.T < 1.4 }), 0.1);
    let landed = false;
    driven(
      play,
      (now) => {
        if (pose(now.runner, now.T).set === 'land') landed = true;
        return {};
      },
      1.5,
    );
    expect(landed).toBe(true);
  });
});

describe('the runner art', () => {
  it('keeps orange to the ears and tail', () => {
    for (const p of everyPose())
      for (const cell of cellsOf(p)) {
        const hex = SC[cell.k] ?? '';
        if (ORANGE_HUE(hex)) expect(FUR.has(cell.k), `${p.set} ${p.i} ${cell.k} ${hex}`).toBe(true);
      }
  });

  it('marks the whole tail as tail, so the double-jump spin hides all of it', () => {
    for (const p of everyPose()) {
      const cells = cellsOf(p);
      const at = new Map(cells.map((c) => [`${c.x},${c.y}`, c.k]));
      for (const c of cells.filter((cell) => cell.k === 'e')) {
        const near = [
          at.get(`${c.x - 1},${c.y}`),
          at.get(`${c.x + 1},${c.y}`),
          at.get(`${c.x},${c.y - 1}`),
          at.get(`${c.x},${c.y + 1}`),
        ];
        expect(
          near.some((k) => k && TAIL.has(k)),
          `${p.set} ${p.i} at ${c.x},${c.y}`,
        ).toBe(false);
      }
    }
  });

  it('hides the tail’s outline with the tail', () => {
    for (const p of everyPose()) {
      const cells = cellsOf(p);
      const at = new Map(cells.map((c) => [`${c.x},${c.y}`, c.k]));
      for (const c of cells.filter((cell) => cell.k === 'o')) {
        const near = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => at.get(`${c.x + dx},${c.y + dy}`)));
        const body = near.some((k) => k && k !== 'o' && !TAIL.has(k));
        expect(body, `${p.set} ${p.i} outline at ${c.x},${c.y} borders only the tail`).toBe(true);
      }
    }
  });

  it('draws the same ears in every frame', () => {
    const ears = (p: Pose) => {
      const cells = cellsOf(p);
      const hood = Math.min(...cells.filter((c) => c.k === 'H').map((c) => c.y));
      const left = Math.min(...cells.filter((c) => c.k === 'H' && c.y === hood).map((c) => c.x));
      return cells
        .filter((c) => c.y < hood)
        .map((c) => `${c.x - left},${c.y - hood},${c.k}`)
        .sort();
    };
    const idle = ears({ set: 'idle', i: 0 });
    for (const p of everyPose()) expect(ears(p), `${p.set} ${p.i}`).toEqual(idle);
  });

  it('makes the visor lens the brightest colour on the runner', () => {
    const lens = Math.max(...[...LENS].map((k) => luma(SC[k] ?? '#000000')));
    const rest = Object.entries(SC)
      .filter(([k]) => !LENS.has(k))
      .map(([, hex]) => luma(hex));
    expect(lens).toBeGreaterThan(Math.max(...rest));
  });

  it('stands every ground frame on the bottom row of the box', () => {
    for (const p of everyPose()) {
      const bottom = Math.max(...cellsOf(p).map((c) => c.y));
      expect(bottom, `${p.set} ${p.i}`).toBe(31);
    }
  });

  it('has a collar in every frame', () => {
    for (const p of everyPose()) {
      const collar = collarOrder(cellsOf(p));
      expect(collar.length, `${p.set} ${p.i}`).toBeGreaterThan(3);
      expect(Math.max(...collar.map((c) => c.y)), `${p.set} ${p.i} reaches the boots`).toBeLessThan(24);
    }
  });
});

describe('collectibles on the runner', () => {
  const withCollected = (n: number): Play => {
    const play = createPlay(boot({ id: 'boot', name: 'Boot' }));
    driven(play, () => ({}), 1.3);
    play.got = Array.from({ length: 8 }, (_, i) => i < n);
    return play;
  };

  it('lights nothing before the first one', () => {
    const play = withCollected(0);
    const plain = cellsOf(pose(play.runner, play.T)).map((c) => SC[c.k]);
    expect(sprPx(play, 1, 0).map(([, , c]) => c)).toEqual(plain);
  });

  it('lights more of the collar with each one, and nothing else', () => {
    let previous = 0;
    for (let n = 1; n <= 8; n++) {
      const play = withCollected(n);
      const cells = cellsOf(pose(play.runner, play.T));
      const px = sprPx(play, 1, 0);
      const changed = cells.filter((cell, i) => px[i]?.[2] !== SC[cell.k]);
      expect(changed.every((c) => COLLAR.has(c.k))).toBe(true);
      expect(changed.length).toBe(litCount(cells, n));
      expect(changed.length).toBeGreaterThanOrEqual(previous);
      previous = changed.length;
    }
    expect(previous).toBe(collarOrder(cellsOf(pose(withCollected(8).runner, withCollected(8).T))).length);
  });
});
