import { DOT_INK, DOT_SIZE, dotGrid, dotGridLevel, dotOffset } from './dotGrid';
import { BG, css, MONO, MUTED_INK, type Rgb, WHITE } from './palette';
import {
  breath,
  type CellTarget,
  lerp,
  type StageGeometry,
  type StageKey,
  type StageMark,
  smooth,
  smoother,
  stageClears,
  stageHaste,
  stagePulses,
  stageView,
} from './stage';
import { rng } from './stageLayouts';
import { blendCells, type LeadState, RING_SIZE, type StageMotion, threadOf } from './stageTween';
import type { CanvasOf, Layer, Settled, StoryScene } from './storyPainter';

const CORE = css(BG);
const WHITE_INK = css(WHITE);
const GRAIN_TILE = 32;
const GRAIN_ALPHA = 0.42;

const colours = new Map<number, string>();
const quarter = (value: number) => (value > 251 ? 255 : Math.max(0, value | 0) & ~3);
const rgb = ([r, g, b]: Rgb) => {
  const key = (quarter(r) << 16) | (quarter(g) << 8) | quarter(b);
  let colour = colours.get(key);
  if (!colour) {
    colour = `rgb(${quarter(r)},${quarter(g)},${quarter(b)})`;
    colours.set(key, colour);
  }
  return colour;
};

const fontOf = (px: number, weight = 400) => `${weight} ${px}px ${MONO}`;

const grainOf = (canvasOf: CanvasOf, context: CanvasRenderingContext2D) => {
  const tile = canvasOf(GRAIN_TILE, GRAIN_TILE);
  const tileContext = tile.getContext('2d');
  if (!tileContext) return null;
  const image = tileContext.createImageData(GRAIN_TILE, GRAIN_TILE);
  const draw = rng(31);
  for (let index = 0; index < image.data.length; index += 4) {
    const value = draw();
    const light = value < 0.5;
    image.data.fill(light ? 255 : 0, index, index + 3);
    image.data[index + 3] = light ? Math.floor(value * 2 * 150) : Math.floor((value - 0.5) * 2 * 120);
  }
  tileContext.putImageData(image, 0, 0);
  return context.createPattern(tile, 'repeat');
};

type View = { geometry: StageGeometry; x: number };

const marksLayer = ({ geometry, x: cx }: View, marks: readonly StageMark[]): Layer => ({
  draw: (context) => {
    for (const mark of marks) {
      if (mark.alpha < 0.01) continue;
      const x = cx + mark.x * geometry.unit;
      const y = geometry.middle + mark.y * geometry.unit;
      context.globalAlpha = mark.alpha;
      context.fillStyle = rgb(mark.colour);
      if (mark.kind === 'text') {
        context.font = fontOf(mark.px, mark.weight);
        context.textAlign = mark.align ?? 'left';
        context.textBaseline = 'alphabetic';
        context.fillText(mark.text, x, y);
      } else if (mark.kind === 'outline') {
        const size = mark.size * geometry.cell;
        context.strokeStyle = rgb(mark.colour);
        context.lineWidth = 1.2;
        context.strokeRect(x - size / 2, y - size / 2, size, size);
      } else if (mark.kind === 'circle') {
        context.beginPath();
        context.arc(x, y, (mark.size * geometry.cell) / 2, 0, 2 * Math.PI);
        context.fill();
      } else {
        const size = mark.size * geometry.cell;
        context.fillRect(x - size / 2, y - size / 2, size, size);
      }
    }
  },
});

const keyLayer = ({ geometry, x: cx }: View, key: StageKey, alpha: number): Layer => ({
  alpha,
  draw: (context) => {
    const px = geometry.mobile ? 9 : 11;
    const left = geometry.mobile ? 16 : cx + (key.x ?? -8.4) * geometry.unit;
    context.font = fontOf(px);
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    key.lines.forEach(({ text, swatch }, line) => {
      const y = geometry.middle + key.y * geometry.unit + line * px * 2;
      let x = left;
      if (swatch) {
        context.fillStyle = rgb(swatch.colour);
        if (swatch.shape === 'circle') {
          context.beginPath();
          context.arc(x + px / 2, y, px / 2, 0, 2 * Math.PI);
          context.fill();
        } else context.fillRect(x, y - px / 2, px, px);
        x += px + 8;
      }
      context.fillStyle = rgb(MUTED_INK);
      context.fillText(text, x, y);
    });
  },
});

const leadLayer = ({ geometry, x: cx }: View, lead: LeadState, still: boolean): Layer => ({
  draw: (context) => {
    const at = (point: { x: number; y: number }) => ({
      x: cx + point.x * geometry.unit,
      y: geometry.middle + point.y * geometry.unit,
    });
    const { x, y } = at(lead);
    context.fillStyle = rgb(lead.colour);
    if (!still) {
      for (const ghost of lead.tail) {
        const tail = at(ghost);
        const size = Math.max(3, ghost.size * geometry.cell);
        context.globalAlpha = ghost.alpha * lead.alpha;
        context.fillRect(tail.x - size / 2, tail.y - size / 2, size, size);
      }
    }
    const size = lead.size * geometry.cell;
    context.globalAlpha = lead.alpha;
    context.fillRect(x - size / 2, y - size / 2, size, size);
    context.fillStyle = CORE;
    context.fillRect(x - size * 0.1, y - size * 0.1, size * 0.2, size * 0.2);
    context.strokeStyle = WHITE_INK;
    context.lineWidth = 1.2;
    const ring = RING_SIZE * geometry.cell;
    context.globalAlpha = lead.ring * lead.alpha;
    context.strokeRect(x - ring / 2, y - ring / 2, ring, ring);
    if (lead.pulse && !still) {
      const pulse = lead.pulse.size * geometry.cell;
      context.globalAlpha = lead.pulse.alpha * lead.alpha;
      context.strokeRect(x - pulse / 2, y - pulse / 2, pulse, pulse);
    }
  },
});

const threadLayer = (
  { geometry, x: cx }: View,
  landings: StageMotion['landings'],
  frame: number,
  hop: number,
): Layer => ({
  draw: (context) => {
    context.fillStyle = WHITE_INK;
    for (const { dots, alpha } of threadOf(landings, frame, hop, geometry.unit)) {
      context.globalAlpha = alpha;
      for (const dot of dots) {
        context.fillRect(cx + dot.x * geometry.unit - 1.2, geometry.middle + dot.y * geometry.unit - 1.2, 2.4, 2.4);
      }
    }
  },
});

export const stageLayers = (canvasOf: CanvasOf) => {
  const placing: CellTarget[] = [];
  const blended: CellTarget[] = [];
  let trailX = new Float32Array(0);
  let trailY = new Float32Array(0);
  let speedX = new Float32Array(0);
  let speedY = new Float32Array(0);
  let primed = false;
  let grain: CanvasPattern | null | undefined;
  let dots: { width: number; height: number; at: { x: number; y: number }[] } | undefined;

  const dotsLayer = ({ geometry }: View, offset: number, level: number): Layer => {
    if (dots?.width !== geometry.width || dots.height !== geometry.height) {
      dots = { width: geometry.width, height: geometry.height, at: dotGrid(geometry, 0) };
    }
    const { at } = dots;
    return {
      alpha: level,
      draw: (context) => {
        context.fillStyle = DOT_INK;
        for (const dot of at) context.fillRect(dot.x + offset, dot.y, DOT_SIZE, DOT_SIZE);
      },
    };
  };

  const cellsLayer = ({ geometry, x: cx }: View, cells: readonly CellTarget[], still: boolean): Layer => ({
    draw: (context) => {
      if (trailX.length !== cells.length) {
        trailX = new Float32Array(cells.length);
        trailY = new Float32Array(cells.length);
        speedX = new Float32Array(cells.length);
        speedY = new Float32Array(cells.length);
        primed = false;
      }
      cells.forEach((cell, index) => {
        const x = cx + cell.x * geometry.unit;
        const y = geometry.middle + cell.y * geometry.unit;
        const size = geometry.cell * cell.scale;
        const jumped = !primed || Math.abs(x - (trailX[index] ?? x)) > 300 || Math.abs(y - (trailY[index] ?? y)) > 300;
        const vx = jumped ? 0 : lerp(speedX[index] ?? 0, x - (trailX[index] ?? x), 0.4);
        const vy = jumped ? 0 : lerp(speedY[index] ?? 0, y - (trailY[index] ?? y), 0.4);
        speedX[index] = vx;
        speedY[index] = vy;
        trailX[index] = x;
        trailY[index] = y;
        if (cell.alpha < 0.01 || size < 0.5) return;
        context.fillStyle = rgb(cell.colour);
        const speed = Math.hypot(vx, vy);
        if (!still && cell.alpha > 0.05 && speed > 0.7) {
          const ghosts = Math.min(4, 1 + Math.floor(speed / (geometry.cell * 0.16)));
          for (let ghost = 1; ghost <= ghosts; ghost++) {
            context.globalAlpha = cell.alpha * 0.24 * (1 - ghost / (ghosts + 1));
            context.fillRect(x - vx * ghost * 2.2 - size / 2, y - vy * ghost * 2.2 - size / 2, size, size);
          }
        }
        context.globalAlpha = cell.alpha;
        context.fillRect(x - size / 2, y - size / 2, size, size);
        if (size > 6) {
          context.fillStyle = CORE;
          const core = size * 0.2;
          context.fillRect(x - core / 2, y - core / 2, core, core);
        }
      });
      primed = true;
    },
  });

  const grainLayer = ({ geometry, x }: View): Layer => ({
    alpha: GRAIN_ALPHA,
    blend: 'source-atop',
    draw: (context) => {
      grain ??= grainOf(canvasOf, context);
      if (!grain) return;
      const reach = geometry.unit * 14.2 * 1.15;
      context.fillStyle = grain;
      context.fillRect(x - reach, geometry.middle - reach, reach * 2, reach * 2);
    },
  });

  return (
    { stages, frame, progress, time, still, forced, pointer }: StoryScene,
    geometry: StageGeometry,
    { phases: { hop, arrive, action }, x, landings, lead }: StageMotion,
    { cells: settled, faded }: Settled,
  ): Layer[] => {
    const current = stages[frame];
    const previous = stages[frame - 1];
    const view: View = { geometry, x };
    const layers: Layer[] = [];

    const dotted = forced ? 0 : dotGridLevel(stages, frame, progress);
    if (dotted > 0.01) layers.push(dotsLayer(view, dotOffset(geometry, x, still ? 0 : time), dotted));
    current?.place(action, placing, still ? undefined : time);
    const target = current ? placing : faded[frame - 1];
    if (target) {
      const cells = blendCells(settled[frame - 1], target, arrive, blended, stageHaste(current));
      layers.push(cellsLayer(view, cells, still));
    }
    if (target?.length) layers.push(grainLayer(view));
    if (current?.marks) {
      const at = stageView(geometry, geometry.width, x, current.side, pointer);
      const moment = { arrive, action, time: still ? 0 : time, mobile: geometry.mobile, view: at };
      layers.push(marksLayer(view, current.marks(moment)));
    }
    const shown = smoother((arrive - 0.5) / 0.5);
    if (current?.key && shown >= 0.02) layers.push(keyLayer(view, current.key, shown));
    const leaving = 1 - smooth(arrive / 0.35);
    if (previous?.key && previous.key !== current?.key && leaving >= 0.02) {
      layers.push(keyLayer(view, previous.key, leaving));
    }
    if (!still) layers.push(threadLayer(view, landings, frame, hop));
    const depth = still ? 0 : stagePulses(current) ? 1 : stagePulses(previous) ? 1 - smooth(hop) : 0;
    const swell = 1 + (breath(time) - 1) * depth;
    if (lead && lead.alpha > 0.01) layers.push(leadLayer(view, { ...lead, size: lead.size * swell }, still));
    if (stageClears(current)) {
      const { width, height } = geometry;
      layers.push({
        alpha: smooth(hop),
        blend: 'destination-out',
        draw: (context) => {
          context.fillStyle = CORE;
          context.fillRect(0, 0, width, height);
        },
      });
    }
    return layers;
  };
};
