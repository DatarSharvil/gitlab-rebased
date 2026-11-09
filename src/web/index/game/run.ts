// Ported from kit 2026-11-08: the loader, the warp, the wipe and the finale (game.js 1153-1161, 1320-1328, 1395-1412).
import { formatFigure } from '../../components/figureFormat';
import type { StoryFigures } from '../storyFigures';
import { clamp } from './kitPalette';

export type RunPhase = 'loading' | 'ready' | 'gathering' | 'opening' | 'playing' | 'wiping' | 'finale' | 'ended';

export interface LoaderStep {
  label: string;
  value: string;
}

export interface Wipe {
  t: number;
  to: number;
  card: boolean;
  swapped: boolean;
}

export type RunEvent = { kind: 'ready' } | { kind: 'entered'; index: number } | { kind: 'ended' };

export interface Run {
  phase: RunPhase;
  still: boolean;
  levels: number;
  index: number;
  steps: LoaderStep[];
  loader: { t: number; u: number; step: number; word: string };
  warp: number;
  wipe: Wipe | null;
  finale: number;
  chrome: boolean;
}

export interface RunOptions {
  figures: StoryFigures;
  levels: number;
  still?: boolean;
}

const LOAD = { full: 5.6, short: 1.2 } as const;
const STEP = { full: 0.6, short: 0.12 } as const;
const WIPE = { full: 2.8, short: 1.2 } as const;
const GATHER = 0.85;
export const FINALE = 1.45;
const OPEN = 1.5;
const CHROME_AT = 0.8;
export const CARD_FROM = 0.2;
export const SWAP_AT = 0.5;
export const CARD_UNTIL = 0.84;

export const stepSeconds = (run: Pick<Run, 'still'>) => (run.still ? STEP.short : STEP.full);

export const wipeSeconds = (run: Pick<Run, 'still'>) => (run.still ? WIPE.short : WIPE.full);

export const loaderSteps = (figures: StoryFigures): LoaderStep[] => [
  { label: 'signing you in', value: 'ok' },
  { label: 'reading merge requests', value: formatFigure(figures.totalMergedMRs) },
  { label: 'reading contribution graph', value: formatFigure(figures.contributions) },
  { label: 'counting reviews given', value: formatFigure(figures.totalReviewedMRs) },
  { label: 'syncing duo history', value: formatFigure(figures.duoReviewedMRs) },
  { label: 'mapping projects', value: formatFigure(figures.projectMerges.length) },
  { label: 'plotting monthly load', value: '12 mo' },
  { label: 'finding your class', value: 'sealed' },
];

const wordOf = (u: number) =>
  u >= 1 ? 'Ready' : u > 0.62 ? `${Math.round(u * 100)}%` : u > 0.36 ? 'Syncing' : 'Loading';

export const createRun = ({ figures, levels, still = false }: RunOptions): Run => ({
  phase: 'loading',
  still,
  levels,
  index: -1,
  steps: loaderSteps(figures),
  loader: { t: 0, u: 0, step: 0, word: wordOf(0) },
  warp: 0,
  wipe: null,
  finale: 0,
  chrome: false,
});

const enterLevel = (run: Run, index: number): RunEvent => {
  run.index = index;
  return { kind: 'entered', index };
};

export const startRun = (run: Run): RunEvent[] => {
  if (run.phase !== 'ready') return [];
  run.warp = 0;
  if (!run.still) {
    run.phase = 'gathering';
    return [];
  }
  run.phase = 'playing';
  run.chrome = true;
  return [enterLevel(run, 0)];
};

const ended = (run: Run): RunEvent[] => {
  run.phase = 'ended';
  run.wipe = null;
  return [{ kind: 'ended' }];
};

export const beamedOut = (run: Run): RunEvent[] => {
  const clearing = run.phase === 'wiping' && run.wipe?.swapped;
  if (run.phase !== 'playing' && run.phase !== 'opening' && !clearing) return [];
  if (run.index + 1 >= run.levels) {
    if (run.still) return ended(run);
    run.phase = 'finale';
    run.wipe = null;
    run.finale = 0;
    return [];
  }
  run.phase = 'wiping';
  run.chrome = true;
  run.wipe = { t: 0, to: run.index + 1, card: false, swapped: false };
  return [];
};

export const restartRun = (run: Run): RunEvent[] => {
  if (run.index < 0) return [];
  run.phase = 'playing';
  run.wipe = null;
  run.finale = 0;
  run.chrome = true;
  return [enterLevel(run, 0)];
};

const stepLoader = (run: Run, dt: number): RunEvent[] => {
  const loader = run.loader;
  loader.t += dt;
  loader.u = clamp(loader.t / (run.still ? LOAD.short : LOAD.full));
  loader.step = Math.min(run.steps.length, Math.floor(loader.t / stepSeconds(run)));
  loader.word = wordOf(loader.u);
  if (loader.u < 1) return [];
  loader.step = run.steps.length;
  run.phase = 'ready';
  return [{ kind: 'ready' }];
};

const stepWipe = (run: Run, wipe: Wipe, dt: number): RunEvent[] => {
  const events: RunEvent[] = [];
  wipe.t += dt / wipeSeconds(run);
  wipe.card = wipe.t >= CARD_FROM && wipe.t < CARD_UNTIL;
  if (wipe.t >= SWAP_AT && !wipe.swapped) {
    wipe.swapped = true;
    if (wipe.to < run.levels) events.push(enterLevel(run, wipe.to));
    else return ended(run);
  }
  if (wipe.t >= 1) {
    run.wipe = null;
    run.phase = 'playing';
  }
  return events;
};

export const stepRun = (run: Run, dt: number): RunEvent[] => {
  switch (run.phase) {
    case 'loading':
      return stepLoader(run, dt);
    case 'gathering':
      run.warp += dt;
      if (run.warp < GATHER) return [];
      run.phase = 'opening';
      run.warp = 0;
      return [enterLevel(run, 0)];
    case 'opening':
      run.warp += dt;
      run.chrome = run.warp >= CHROME_AT;
      if (run.warp >= OPEN) run.phase = 'playing';
      return [];
    case 'wiping':
      return run.wipe ? stepWipe(run, run.wipe, dt) : [];
    case 'finale':
      run.finale += dt;
      return run.finale >= FINALE ? ended(run) : [];
    default:
      return [];
  }
};

export const loaderMark = (gitlabYear: string): string => {
  const year = gitlabYear.slice(-2);
  return `RB${year} · FY${year}`;
};
