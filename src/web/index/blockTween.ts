import { BLOCK_COUNT, BLOCK_FILL, BLOCK_SIDE, type Block } from './blockLayer';
import { clampProgress } from './frames/frameProgress';

export const TRANSITION_STRETCH = 1;

export const STAGGER_SPREAD = 0.35;

export const BURST_DISTANCE = 0.08;

export const SCATTER_RADIUS = 0.5;

export interface Stretch {
  start: number;
  end: number;
}

export interface Passage {
  from: number;
  to: number;
  progress: number;
}

export const passageAt = (
  scroll: number,
  stretches: readonly Stretch[],
  stretch: number = TRANSITION_STRETCH,
): Passage => {
  const index = Math.max(
    0,
    stretches.findLastIndex(({ start }) => start <= scroll),
  );
  const leaving = stretches[index];
  const coming = stretches[index + 1];
  if (!leaving || !coming || scroll < leaving.end) return { from: index, to: index, progress: 0 };
  const middle = (leaving.end + coming.start) / 2;
  const half = ((coming.start - leaving.end) * clampProgress(stretch)) / 2;
  const progress = half > 0 ? clampProgress((scroll - middle + half) / (2 * half)) : scroll < middle ? 0 : 1;
  return { from: index, to: index + 1, progress };
};

export interface Between {
  from?: readonly Block[];
  to?: readonly Block[];
  arriving: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// A block's random draws, the same on every scroll so the passage plays back in reverse.
const seeded = (salt: number) =>
  Float64Array.from({ length: BLOCK_COUNT }, (_, index) => {
    let hash = Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
    hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
    hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
    return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32;
  });

const delays = seeded(0).map((draw) => draw * STAGGER_SPREAD);
const bursts = seeded(3).map((draw) => BURST_DISTANCE * (0.5 + 0.5 * draw));
const angles = seeded(1).map((draw) => draw * 2 * Math.PI);
const scatterX = angles.map(Math.cos);
const scatterY = angles.map(Math.sin);
const scatters = seeded(2).map((draw) => SCATTER_RADIUS * (0.4 + 0.6 * draw));

const smooth = (t: number) => t * t * (3 - 2 * t);

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

const gridSide = (block: Block) => (block.size / BLOCK_FILL) * BLOCK_SIDE;

const place = (block: Block, from: Block, x: number, y: number, opacity: number) => {
  block.x = x;
  block.y = y;
  block.size = from.size;
  block.colour = from.colour;
  block.lit = from.lit;
  block.opacity = opacity;
};

const blank = (): Block => ({ x: 0, y: 0, size: 0, colour: '', lit: 0, opacity: 0 });

export const tweenBlocks = ({ from, to, arriving }: Between, progress: number, out: Block[]): Block[] => {
  const t = clampProgress(progress);
  const count = Math.max(from?.length ?? 0, to?.length ?? 0);
  const first = from?.[0];
  const last = from?.[count - 1];
  const centreX = first && last ? (first.x + last.x + last.size) / 2 : 0;
  const centreY = first && last ? (first.y + last.y + last.size) / 2 : 0;
  out.length = count;
  for (let index = 0; index < count; index++) {
    const a = from?.[index] ?? to?.[index];
    const b = to?.[index] ?? a;
    if (!a || !b) continue;
    const block = out[index] ?? blank();
    out[index] = block;
    const own = clampProgress((t - (delays[index] ?? 0)) / (1 - STAGGER_SPREAD));
    const departs = !to || a.lit > 0;
    const arrives = !from || index < arriving;
    if ((departs || arrives) && own < 0.5) {
      const leaving = own * 2;
      if (!from) {
        place(block, a, a.x, a.y, 0);
        continue;
      }
      let dx = 0;
      let dy = 0;
      if (!to) {
        const away = easeOut(leaving) * (scatters[index] ?? 0) * gridSide(a);
        dx = (scatterX[index] ?? 0) * away;
        dy = (scatterY[index] ?? 0) * away;
      } else if (departs) {
        const outX = a.x + a.size / 2 - centreX;
        const outY = a.y + a.size / 2 - centreY;
        const push = (easeOut(leaving) * (bursts[index] ?? 0) * gridSide(a)) / (Math.hypot(outX, outY) || 1);
        dx = outX * push;
        dy = outY * push;
      }
      place(block, a, a.x + dx, a.y + dy, a.opacity * (1 - smooth(leaving)));
      continue;
    }
    if (departs || arrives) {
      const landing = own * 2 - 1;
      if (!to) {
        place(block, b, b.x, b.y, 0);
        continue;
      }
      const away = arrives ? (1 - easeOut(landing)) * (scatters[index] ?? 0) * gridSide(b) : 0;
      place(
        block,
        b,
        b.x + (scatterX[index] ?? 0) * away,
        b.y + (scatterY[index] ?? 0) * away,
        b.opacity * smooth(landing),
      );
      continue;
    }
    const slid = smooth(own);
    block.x = lerp(a.x, b.x, slid);
    block.y = lerp(a.y, b.y, slid);
    block.size = lerp(a.size, b.size, slid);
    block.colour = own < 0.5 ? a.colour : b.colour;
    block.lit = own < 0.5 ? a.lit : b.lit;
    block.opacity = lerp(a.opacity, b.opacity, slid);
  }
  return out;
};
