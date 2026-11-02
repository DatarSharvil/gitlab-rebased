import { doneOf, type Gathering, inkOf, LONGEST_STEP, meterClock, meterHead, showsARun, storyRun } from './meter';
import type { Rgb } from './palette';
import { type GridPoint, lerp, type StageGeometry } from './stage';
import { hash2 } from './stageLayouts';
import { headOnScreen, type StageMotion } from './stageTween';
import type { StoryScene } from './storyPainter';

const POINTS_PER_SET = { wide: 14, narrow: 9 };
export const TRAVEL = 1.6;
const STAGGER = 0.8;
const ENTRANCE = 0.3;
const GLIDE = 0.06;
const SCATTER = 0.01;
const TWINKLING = 0.3;

interface Top extends GridPoint {
  id: number;
}

interface Rising {
  from: GridPoint;
  since: number;
}

export interface Burst {
  ink: Rgb;
  points: readonly Rising[];
}

export interface Head extends GridPoint {
  ring: boolean;
}

export interface Lit {
  drift: number;
  motion: StageMotion;
  head: Head | undefined;
  twinkles: readonly Top[];
  bursts: readonly Burst[];
}

export const lightPixel = ({ mobile }: StageGeometry): number => (mobile ? 4 : 5);

const topsSeen = (geometry: StageGeometry, above: number) => {
  const pixel = lightPixel(geometry);
  const columns = Math.ceil(geometry.width / pixel);
  const seen: Top[] = [];
  for (let row = 0; row < Math.floor(above / pixel); row++) {
    for (let column = 0; column < columns; column++) {
      if (hash2(column, row + 47) < SCATTER) {
        seen.push({ x: (column + 0.5) * pixel, y: (row + 0.5) * pixel, id: row * 4096 + column });
      }
    }
  }
  return seen;
};

export const sceneLights = () => {
  const clock = meterClock();
  let drift = 0;
  let glided: number | undefined;
  let landed: number | undefined;
  let bursts: Burst[] = [];

  const meter = (run: Gathering, geometry: StageGeometry, motion: StageMotion, step: number) => {
    const rest = headOnScreen(motion, geometry);
    const target = rest && meterHead(rest.x, run);
    glided = target === undefined || glided === undefined ? target : lerp(glided, target, step);
    return glided === undefined || !rest ? undefined : { x: glided, y: rest.y };
  };

  return (scene: StoryScene, geometry: StageGeometry, motion: StageMotion): Lit => {
    const { stages, frame, time, still, gathering } = scene;
    const run = gathering ?? storyRun(stages, frame);
    const before = drift;
    drift = clock(time, run);
    const eased = (rate: number, passed: number) =>
      still ? 1 : 1 - (1 - rate) ** (Math.min(passed, LONGEST_STEP) * 60);
    const at = gathering ? meter(run, geometry, motion, eased(GLIDE, drift - before)) : headOnScreen(motion, geometry);
    const lit = { drift, motion };
    if (!at || !showsARun(run)) return { ...lit, head: undefined, twinkles: [], bursts: [] };

    const done = doneOf(run);
    if (landed === undefined || done < landed) {
      landed = done;
      bursts = [];
    }
    const twinkling = run.kind === 'queued' && (!still || gathering !== undefined);
    const firing = landed < done && !still;
    const tops = twinkling || firing ? topsSeen(geometry, at.y) : [];
    for (let set = landed; set < done && firing; set++) {
      const points: Rising[] = [];
      for (let point = 0; point < POINTS_PER_SET[geometry.mobile ? 'narrow' : 'wide']; point++) {
        const from = tops[Math.floor(hash2(set * 97 + point, 13) * tops.length)];
        if (from) points.push({ from, since: drift + (set - landed) * ENTRANCE + hash2(set, point * 7) * STAGGER });
      }
      bursts.push({ ink: inkOf(set, run.of), points });
    }
    landed = done;
    bursts = bursts.filter(({ points }) => points.some(({ since }) => drift - since < TRAVEL));
    return {
      ...lit,
      head: { ...at, ring: run.kind === 'whole' },
      twinkles: twinkling ? tops.filter(({ id }) => hash2(id, 29) < TWINKLING) : [],
      bursts,
    };
  };
};
