import { drawGlitch, drawMotes } from './atmosphere';
import { type Play, SH, SW } from './engine';
import { type CanvasOf, contextOf } from './kitDither';
import { clamp, type Hex, mixc, rgba, Vb } from './kitPalette';
import type { Frame, Paint } from './level';
import { atmTeleport, drawArt, drawChar, drawPickup, padGlow, padLights, SC, sprPx, visorLight } from './runner';

export interface Surface {
  canvas: HTMLCanvasElement;
  live: HTMLCanvasElement;
  canvasOf: CanvasOf;
  sprites: Paint['sprites'];
}

export const surfaceFor = (canvas: HTMLCanvasElement, canvasOf: CanvasOf, W: number, H: number): Surface => {
  canvas.width = W;
  canvas.height = H;
  return { canvas, live: canvasOf(W, H), canvasOf, sprites: new Map() };
};

export const reflect = ({ X, W, H, T, cx, play }: Frame<Play>, mid: HTMLCanvasElement, tint: Hex = Vb[2]) => {
  const { PY } = play.level.geometry;
  const y0 = PY + 13;
  const n = Math.min(H - y0, Math.round(H * 0.26));
  X.globalAlpha = 0.38;
  for (let i = 0; i < n; i++) {
    if ((i + Math.floor(T * 4)) % 5 === 0) continue;
    const sh = Math.round(Math.sin(i * 0.45 + T * 2.2) * (1 + i * 0.05));
    const sy = PY - 1 - Math.floor(i * 1.15);
    if (sy < 0) break;
    X.drawImage(mid, cx, sy, W, 1, sh, y0 + i, W, 1);
  }
  X.globalAlpha = 1;
  X.fillStyle = rgba(tint, 0.32);
  X.fillRect(0, y0, W, n);
  const ch = play.runner;
  if (ch.hidden) return;
  const ox = Math.round(ch.x) - cx - Math.floor(SW / 2);
  X.globalAlpha = 0.4;
  for (const [x, y, c] of sprPx(play, 0, ch.face, ch.air > 0, 0)) {
    if (c === SC.o || (y + Math.floor(T * 4)) % 5 === 0) continue;
    X.fillStyle = mixc(c, Vb[3], 0.5);
    X.fillRect(ox + x + Math.round(Math.sin(y * 0.5 + T * 2.2)), y0 + (SH - 1 - y) - (PY - Math.round(ch.y)), 1, 1);
  }
  X.globalAlpha = 1;
};

export const drawPlay = (surface: Surface, play: Play) => {
  const X = contextOf(surface.canvas);
  const LX = contextOf(surface.live);
  const { W, H } = play.view;
  const level = play.level;
  level.built ??= level.build(surface.canvasOf, play.view);
  const cx = Math.round(play.cam);
  const cy = Math.round(play.camY);
  const frame: Frame<Play> = { X, W, H, T: play.T, canvasOf: surface.canvasOf, sprites: surface.sprites, cx, cy, play };
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.imageSmoothingEnabled = false;
  LX.clearRect(0, 0, W, H);
  level.back(frame);
  if (level.built.mid) X.drawImage(level.built.mid, -cx, -cy);
  if (level.built.wat && level.built.mid) reflect(frame, level.built.mid);
  if (level.dimK > 0) {
    X.fillStyle = rgba(Vb[0], 0.8 * level.dimK);
    X.fillRect(0, 0, W, H);
  }
  LX.setTransform(1, 0, 0, 1, -cx, -cy);
  level.live(LX, frame);
  padLights(LX, play);
  drawArt(LX, play);
  drawChar(LX, play, H);
  drawPickup(LX, play);
  LX.setTransform(1, 0, 0, 1, 0, 0);
  if (play.pb) {
    X.fillStyle = rgba(Vb[0], 0.35 * Math.sin(clamp(play.pb.t / 1.1) * Math.PI));
    X.fillRect(0, 0, W, H);
  }
  X.drawImage(surface.live, 0, 0);
  X.globalCompositeOperation = 'lighter';
  level.glow(frame);
  if (!play.runner.hidden) visorLight(frame);
  X.globalCompositeOperation = 'source-over';
  drawMotes(frame, level.motes, cx, cy);
  level.fg(frame);
  if (play.glitch > 0) {
    drawGlitch(frame, surface.canvas, play.glitch);
    play.glitch--;
  }
  level.atm(frame);
  padGlow(frame);
  atmTeleport(frame);
};
