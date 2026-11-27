import { drawGlitch, drawMotes } from './atmosphere';
import type { Band } from './captionBand';
import type { Play } from './engine';
import { type CanvasOf, contextOf } from './kitDither';
import { clamp, rgba, Vb } from './kitPalette';
import type { Frame, Paint } from './level';
import { atmTeleport, drawArt, drawChar, drawPickup, padGlow, padLights, visorLight } from './runner';
import { reflect } from './scenery';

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

export const drawPlay = (surface: Surface, play: Play, atmosphere = 1) => {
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
  if (level.built.wat && level.built.mid) reflect(frame, level.built.mid, level.geometry.PY);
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
  X.globalAlpha = atmosphere;
  level.atm(frame);
  padGlow(frame);
  atmTeleport(frame);
  X.globalAlpha = 1;
  if (play.band) drawOverBand(surface, frame, play.band);
};

const drawOverBand = (surface: Surface, frame: Frame<Play>, band: Band) => {
  const { X, H, cx, cy, play } = frame;
  const LX = contextOf(surface.live);
  X.save();
  X.beginPath();
  X.rect(band.x, band.y, band.w, band.h);
  X.clip();
  X.fillStyle = rgba(Vb[0], 0.8 * band.alpha);
  X.fillRect(band.x, band.y, band.w, band.h);
  LX.clearRect(0, 0, frame.W, H);
  LX.setTransform(1, 0, 0, 1, -cx, -cy);
  drawArt(LX, play);
  drawChar(LX, play, H);
  drawPickup(LX, play);
  LX.setTransform(1, 0, 0, 1, 0, 0);
  X.drawImage(surface.live, 0, 0);
  if (!play.runner.hidden) {
    X.globalCompositeOperation = 'lighter';
    visorLight(frame);
    X.globalCompositeOperation = 'source-over';
  }
  X.restore();
};
