// Ported from kit 2026-11-08: the opening, the wipe and the finale (game.js 1153-1161, 1320-1328, 1402-1412).
export type RunPhase =
  | 'flying'
  | 'opening'
  | 'start'
  | 'playing'
  | 'wiping'
  | 'finale'
  | 'ended'
  | 'collapsing'
  | 'returning'
  | 'closing';

export interface Wipe {
  t: number;
  to: number;
  card: boolean;
  swapped: boolean;
}

export type RunEvent = { kind: 'entered'; index: number } | { kind: 'ended' };

export interface Run {
  phase: RunPhase;
  still: boolean;
  levels: number;
  index: number;
  warp: number;
  wipe: Wipe | null;
  finale: number;
  chrome: boolean;
  entering: number;
  held: boolean;
}

export interface RunOptions {
  levels: number;
  still?: boolean;
  straightIn?: boolean;
}

const WIPE = { full: 2.8, short: 1.2 } as const;
export const FINALE = 1.45;
const FLY_IN = 0.85;
const OPEN = 1.5;
export const COLLAPSE = 0.35;
const CLOSE = 0.8;
const CHROME_AT = 0.8;
export const CARD_FROM = 0.2;
export const SWAP_AT = 0.5;
export const CARD_UNTIL = 0.84;

export const flight = (run: Pick<Run, 'phase' | 'warp'>) => (run.phase === 'returning' ? FLY_IN - run.warp : run.warp);

export const shut = (run: Pick<Run, 'warp'>) => Math.min(1, run.warp / CLOSE);

export const wipeSeconds = (run: Pick<Run, 'still'>) => (run.still ? WIPE.short : WIPE.full);

export const createRun = ({ levels, still = false, straightIn = false }: RunOptions): Run => ({
  phase: straightIn ? 'opening' : 'start',
  still,
  levels,
  index: -1,
  warp: 0,
  wipe: null,
  finale: 0,
  chrome: false,
  entering: 0,
  held: false,
});

const enterLevel = (run: Run, index: number): RunEvent => {
  run.index = index;
  return { kind: 'entered', index };
};

const playingFrom = (run: Run, index: number): RunEvent => {
  run.phase = 'playing';
  run.chrome = true;
  return enterLevel(run, index);
};

export const startRun = (run: Run): RunEvent[] => {
  if (run.index >= 0 || run.phase !== 'opening') return [];
  run.warp = 0;
  return [run.still ? playingFrom(run, 0) : enterLevel(run, 0)];
};

export const pickLevel = (run: Run, index: number): RunEvent[] => {
  if (run.phase !== 'start') return [];
  run.held = false;
  run.entering = Math.min(Math.max(0, index), run.levels - 1);
  run.warp = 0;
  if (run.still) return [playingFrom(run, run.entering)];
  run.phase = 'flying';
  return [];
};

const ended = (run: Run): RunEvent[] => {
  run.phase = 'ended';
  run.wipe = null;
  return [{ kind: 'ended' }];
};

export const skipToCard = (run: Run): RunEvent[] => {
  if (run.phase !== 'start') return [];
  run.held = false;
  if (run.still) return ended(run);
  run.phase = 'finale';
  run.finale = 0;
  return [];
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
  if (run.index < 0 && run.phase !== 'ended') return [];
  run.wipe = null;
  run.finale = 0;
  return [playingFrom(run, 0)];
};

export const openMenu = (run: Run): RunEvent[] => {
  if (run.phase !== 'playing') return [];
  run.held = true;
  run.warp = 0;
  run.chrome = false;
  run.phase = run.still ? 'start' : 'closing';
  return [];
};

export const resumeLevel = (run: Run): RunEvent[] => {
  if (run.phase !== 'start' || !run.held) return [];
  run.warp = 0;
  if (!run.still) {
    run.phase = 'flying';
    return [];
  }
  run.phase = 'playing';
  run.chrome = true;
  run.held = false;
  return [];
};

export const leaveLevel = (run: Run): RunEvent[] => {
  if (run.phase !== 'start' || !run.held) return [];
  run.held = false;
  run.index = -1;
  run.warp = 0;
  return [{ kind: 'ended' }];
};

export const backToStart = (run: Run): RunEvent[] => {
  if (run.phase !== 'ended') return [];
  run.phase = run.still ? 'start' : 'collapsing';
  run.index = -1;
  run.warp = 0;
  run.finale = 0;
  run.chrome = false;
  return [];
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
    case 'flying':
      run.warp += dt;
      if (run.warp < FLY_IN) return [];
      run.warp = 0;
      run.phase = 'opening';
      return run.held ? [] : [enterLevel(run, run.entering)];
    case 'opening':
      run.warp += dt;
      run.chrome = run.warp >= CHROME_AT;
      if (run.warp >= OPEN) {
        run.phase = 'playing';
        run.held = false;
      }
      return [];
    case 'closing':
      run.warp += dt;
      if (run.warp >= CLOSE) {
        run.warp = 0;
        run.phase = 'start';
      }
      return [];
    case 'collapsing':
      run.warp += dt;
      if (run.warp >= COLLAPSE) {
        run.warp = 0;
        run.phase = 'returning';
      }
      return [];
    case 'returning':
      run.warp += dt;
      if (run.warp >= FLY_IN) {
        run.warp = 0;
        run.phase = 'start';
      }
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
