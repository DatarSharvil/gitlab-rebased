import { describe, expect, it } from 'vitest';
import { hexRGB } from '../../components/hex';
import { createPlay, enter, type Play, stepPlay } from './engine';
import { ORANGE } from './kitPalette';
import { boot } from './levels/boot';
import { driven } from './playLevel';
import { cellsOf, FLARED, LENS, litCount, type Pose, pose, SC, SCARF, scarfOrder, sprPx, TAIL } from './runner';
import { RUNNER_BOX, RUNNER_FRAMES, VISOR } from './runnerFrames';

const still = { air: 0, vx: 0, vy: 0, walk: 0, land: 0, glide: false, spin: 0 };

const luma = (hex: string) => {
  const [r, g, b] = hexRGB(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const everyPose = (): Pose[] =>
  (Object.keys(RUNNER_FRAMES) as (keyof typeof RUNNER_FRAMES)[]).flatMap((set) =>
    RUNNER_FRAMES[set].map((_, i) => ({ set, i })),
  );

describe('the runner frame picker', () => {
  it('cycles the idle frames every 220 ms', () => {
    const n = RUNNER_FRAMES.idle.length;
    expect(pose(still, 0.01)).toEqual({ set: 'idle', i: 0 });
    expect(pose(still, 0.23)).toEqual({ set: 'idle', i: 1 });
    expect(pose(still, 0.22 * n + 0.01)).toEqual({ set: 'idle', i: 0 });
  });

  it('cycles the run frames every 90 ms of running', () => {
    const running = (walk: number) => pose({ ...still, vx: 92, walk }, 0);
    const n = RUNNER_FRAMES.run.length;
    expect(running(0.005)).toEqual({ set: 'run', i: 0 });
    expect(running(0.095)).toEqual({ set: 'run', i: 1 });
    expect(running(0.09 * n + 0.005)).toEqual({ set: 'run', i: 0 });
  });

  it('rises, tops out and falls by vertical speed', () => {
    expect(pose({ ...still, air: 1, vy: -150 }, 0).set).toBe('rise');
    expect(pose({ ...still, air: 1, vy: 10 }, 0).set).toBe('top');
    expect(pose({ ...still, air: 1, vy: 150 }, 0).set).toBe('fall');
  });

  it('holds the land frame just after touchdown', () => {
    expect(pose({ ...still, land: 0.05, vx: 92 }, 0).set).toBe('land');
  });

  it('spreads the cloak to glide', () => {
    expect(pose({ ...still, air: 1, vy: 34, glide: true }, 0).set).toBe('glide');
  });

  it('somersaults through the double jump, one frame after the other', () => {
    const n = RUNNER_FRAMES.spin.length;
    const spun = (spin: number) => pose({ ...still, air: 1, vy: -150, spin }, 0);
    expect([spun(0.001), spun(0.499)]).toEqual([
      { set: 'spin', i: 0 },
      { set: 'spin', i: n - 1 },
    ]);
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
  it('keeps brand orange to the cloak', () => {
    for (const p of everyPose())
      for (const cell of cellsOf(p)) if (SC[cell.k] === ORANGE) expect(cell.k, `${p.set} ${p.i}`).toBe('O');
  });

  it('marks the whole tail as tail, so the glide’s sparkles trail from all of it', () => {
    for (const p of everyPose()) {
      const cells = cellsOf(p);
      const at = new Map(cells.map((c) => [`${c.x},${c.y}`, c.k]));
      for (const c of cells.filter((cell) => cell.k === 'g' || cell.k === 'f')) {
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

  it('marks the tail’s own outline as tail', () => {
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

  it('keeps a visor in every frame, at the cone’s origin wherever the head is not turning', () => {
    for (const p of everyPose()) {
      const lens = cellsOf(p).filter((c) => LENS.has(c.k));
      expect(lens.length, `${p.set} ${p.i}`).toBeGreaterThan(0);
      if (p.set === 'spin' || p.set === 'glide') continue;
      expect(Math.abs(Math.max(...lens.map((c) => c.x)) - VISOR.x), `${p.set} ${p.i}`).toBeLessThanOrEqual(2);
    }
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
      expect(bottom, `${p.set} ${p.i}`).toBe(RUNNER_BOX.h - 1);
    }
  });

  it('wears the scarf in every frame', () => {
    for (const p of everyPose()) {
      const scarf = scarfOrder(cellsOf(p));
      expect(scarf.length, `${p.set} ${p.i}`).toBeGreaterThan(3);
      if (p.set === 'spin') continue;
      expect(Math.max(...scarf.map((c) => c.y)), `${p.set} ${p.i} reaches the boots`).toBeLessThan(RUNNER_BOX.h * 0.75);
    }
  });
});

describe('the runner’s run effects', () => {
  const landed = () => {
    const play = createPlay(boot({ id: 'boot', name: 'Boot' }));
    driven(play, () => ({}), 1.3);
    return play;
  };

  it('kicks up dust behind each stride, and none standing still', () => {
    const play = landed();
    driven(play, () => ({}), 0.6);
    expect(play.dust).toEqual([]);
    let most = 0;
    driven(
      play,
      (now) => {
        most = Math.max(most, now.dust.length);
        if (now.dust[0]) expect(now.dust[0].x).toBeLessThan(now.runner.x);
        return { right: true };
      },
      1,
    );
    expect(most).toBeGreaterThan(0);
  });

  it('streaks behind the runner only after half a second at full speed', () => {
    const play = landed();
    const extra = () => sprPx(play, 1, 0).length - cellsOf(pose(play.runner, play.T)).length;
    driven(play, () => ({ right: true }), 0.3);
    expect(extra()).toBe(0);
    let streaked = false;
    driven(
      play,
      () => {
        streaked ||= extra() > 0;
        return { right: true };
      },
      0.6,
    );
    expect(streaked).toBe(true);
  });

  it('lights one puff in eight for each collectible held', () => {
    const lit = (n: number) => {
      const play = landed();
      play.got = play.got.map((_, i) => i < n);
      const seen = new Map<object, boolean>();
      driven(
        play,
        (now) => {
          for (const d of now.dust) seen.set(d, d.lit);
          return { right: true };
        },
        3.2,
      );
      const first = [...seen.values()].slice(0, 8);
      return { lit: first.filter(Boolean).length, of: first.length };
    };
    expect(lit(0).lit).toBe(0);
    expect(lit(3).lit).toBe(3);
    expect(lit(8).lit).toBe(lit(8).of);
  });

  it('flares the scarf and the boots, and leaves the cloak its orange', () => {
    const play = landed();
    const cells = cellsOf(pose(play.runner, play.T));
    const px = sprPx(play, 1, 0, 1);
    const changed = cells.filter((cell, i) => px[i]?.[2] !== SC[cell.k]).map((c) => c.k);
    expect(changed.every((k) => FLARED.has(k))).toBe(true);
    expect(changed.some((k) => SCARF.has(k))).toBe(true);
    expect(changed.some((k) => k === 'B' || k === 'b')).toBe(true);
  });

  it('trails sparks once it holds a collectible, and none before', () => {
    const sparked = (n: number) => {
      const play = landed();
      play.got = play.got.map((_, i) => i < n);
      let most = 0;
      driven(
        play,
        (now) => {
          most = Math.max(most, now.sparks.length);
          return { right: true };
        },
        2,
      );
      return most;
    };
    expect(sparked(0)).toBe(0);
    expect(sparked(8)).toBeGreaterThan(0);
  });

  it('skids into a turn from a run at any frame rate', () => {
    for (const fps of [30, 60, 120]) {
      const play = landed();
      driven(play, () => ({ right: true }), 1);
      play.dust = [];
      play.held = { left: true, right: false, jump: false };
      stepPlay(play, 1 / fps);
      expect(play.dust.filter((d) => d.vx > 0)).toHaveLength(1);
    }
  });

  it('leaves no dust or sparks behind on a restart', () => {
    const play = landed();
    play.got = play.got.map(() => true);
    driven(play, () => ({ right: true }), 1);
    expect(play.dust.length + play.sparks.length).toBeGreaterThan(0);
    enter(play, play.level);
    expect(play.dust).toEqual([]);
    expect(play.sparks).toEqual([]);
  });

  it('lands a jump in a puff on each side', () => {
    const play = landed();
    driven(play, (now) => ({ jump: now.T < 1.4 }), 0.1);
    let sides = new Set<number>();
    driven(
      play,
      (now) => {
        if (now.dust.length === 2) sides = new Set(now.dust.map((d) => Math.sign(d.vx)));
        return {};
      },
      1.5,
    );
    expect([...sides].sort()).toEqual([-1, 1]);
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

  it('lights more of the scarf with each one, and nothing else', () => {
    let previous = 0;
    for (let n = 1; n <= 8; n++) {
      const play = withCollected(n);
      const cells = cellsOf(pose(play.runner, play.T));
      const px = sprPx(play, 1, 0);
      const changed = cells.filter((cell, i) => px[i]?.[2] !== SC[cell.k]);
      expect(changed.every((c) => SCARF.has(c.k))).toBe(true);
      expect(changed.length).toBe(litCount(cells, n));
      expect(changed.length).toBeGreaterThanOrEqual(previous);
      previous = changed.length;
    }
    expect(previous).toBe(scarfOrder(cellsOf(pose(withCollected(8).runner, withCollected(8).T))).length);
  });
});
