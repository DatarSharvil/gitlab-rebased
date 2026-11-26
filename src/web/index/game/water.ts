import { rng } from '~/shared/seededRandom';
import { glitch, type Play, sound, toast } from './engine';
import { tree } from './foliage';
import { type Foliage, type Trunk, Vb } from './kitPalette';
import type { Frame, Plat } from './level';
import { type G2, rect } from './paint';
import type { RunnerSound } from './runnerSound';

const RESPAWN_AFTER = 0.55;

export const waterFall = (
  play: Play,
  dt: number,
  deep: number,
  { splash, respawnOn }: { splash: RunnerSound; respawnOn?: (p: Plat) => boolean },
) => {
  const level = play.level;
  const ch = play.runner;
  const { PY, plats, spawn } = level.geometry;
  if (ch.y > deep && !level.fall && !play.tp) {
    level.fall = 1;
    level.fT = 0;
    glitch(play, 2);
    toast(play, 'Into the water');
    sound(play, splash);
    level.splash = { x: ch.x, t: 0 };
  }
  if (level.fall) {
    level.fT += dt;
    if (level.fT > RESPAWN_AFTER) {
      const back = plats
        .filter(respawnOn ?? ((p) => p.y <= PY + 0.5 && p.x + p.w < ch.x - 6 && !p.noRespawn))
        .sort((a, b) => b.x - a.x)[0];
      ch.x = back ? back.x + back.w - 10 : spawn.x;
      ch.y = back ? back.y : spawn.y;
      ch.vy = 0;
      ch.vx = 0;
      ch.air = 0;
      level.fall = 0;
    }
  }
  if (level.splash) {
    level.splash.t += dt;
    if (level.splash.t > 1) level.splash = null;
  }
};

export const drawSplash = (g: G2, { play, T }: Frame<Play>, y: number) => {
  const splash = play.level.splash;
  if (!splash) return;
  const r = rng(Math.floor(T * 30));
  for (let k = 0; k < 12; k++) {
    const u = splash.t;
    const x = splash.x + (k - 6) * 3 * u * 2;
    const yy = y - Math.sin(Math.min(1, u * 1.6) * Math.PI) * (10 + (k % 4) * 3) + r() * 2;
    rect(g, x, yy, 1, 1, k % 3 ? Vb[9] : Vb[11]);
  }
};

export const mangrove = (g: G2, x: number, wy: number, h: number, seed: number, p: Foliage, tk: Trunk) => {
  const r = rng(seed);
  for (let i = 0; i < 4; i++) {
    const dir = i % 2 ? 1 : -1;
    const len = 6 + Math.floor(r() * 8);
    for (let k = 0; k < len; k++) rect(g, x + dir * k * 0.8 - 1, wy - len * 0.9 + k * 0.9, 2, 1, tk.d);
  }
  tree(g, x, wy - 4, h, seed, p, tk, 0.6);
  rect(g, x - 2, wy - 5, 5, 2, tk.o);
};
