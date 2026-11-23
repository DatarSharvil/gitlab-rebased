// Ported from kit 2026-11-08: the opening, the wipe and the finale (game.js 1153-1161, 1320-1328, 1402-1412).
export type RunPhase =
  | 'flying'
  | 'opening'
  | 'closing'
  | 'returning'
  | 'start'
  | 'playing'
  | 'wiping'
  | 'finale'
  | 'ended';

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
  startScreen: boolean;
  levels: number;
  index: number;
  warp: number;
  wipe: Wipe | null;
  finale: number;
  chrome: boolean;
  target: number;
  resuming: boolean;
}

export interface RunOptions {
  levels: number;
  still?: boolean;
  startScreen?: boolean;
  menuFirst?: boolean;
  flyIn?: boolean;
}

const WIPE = { full: 2.8, short: 1.2 } as const;
export const FINALE = 1.45;
export const FLY_IN = 0.85;
const OPEN = 1.5;
export const CLOSE = 0.8;
const CHROME_AT = 0.8;
export const CARD_FROM = 0.2;
export const SWAP_AT = 0.5;
export const CARD_UNTIL = 0.84;

export const wipeSeconds = (run: Pick<Run, 'still'>) => (run.still ? WIPE.short : WIPE.full);

// PROTOTYPE, not for main: the menu comes first unless the loader sent the reader straight in, and
// Start flies its field into Boot.
const firstPhase = ({ still = false, startScreen = false, menuFirst = true, flyIn = false }: RunOptions): RunPhase => {
  if (startScreen && menuFirst) return 'start';
  return flyIn && !still ? 'flying' : 'opening';
};

export const createRun = (options: RunOptions): Run => ({
  phase: firstPhase(options),
  still: options.still ?? false,
  startScreen: options.startScreen ?? false,
  levels: options.levels,
  index: -1,
  warp: 0,
  wipe: null,
  finale: 0,
  chrome: false,
  target: 0,
  resuming: false,
});

const enterLevel = (run: Run, index: number): RunEvent => {
  run.index = index;
  return { kind: 'entered', index };
};

export const startRun = (run: Run): RunEvent[] => {
  if (run.index >= 0 || run.phase === 'flying' || run.phase === 'start') return [];
  run.warp = 0;
  if (run.still) {
    run.phase = 'playing';
    run.chrome = true;
  }
  return [enterLevel(run, 0)];
};

// PROTOTYPE, not for main: the in-game menu. The iris closes on the runner, and Continue flies back in.
export const openMenu = (run: Run): RunEvent[] => {
  if (run.phase !== 'playing' || !run.startScreen) return [];
  run.resuming = true;
  run.warp = 0;
  run.chrome = false;
  run.phase = run.still ? 'start' : 'closing';
  return [];
};

export const resumeFromMenu = (run: Run): RunEvent[] => {
  if (run.phase !== 'start' || !run.resuming) return [];
  run.warp = 0;
  if (run.still) {
    run.phase = 'playing';
    run.chrome = true;
    run.resuming = false;
    return [];
  }
  run.phase = 'flying';
  return [];
};

export const playFromStart = (run: Run): RunEvent[] => {
  if (run.phase !== 'start') return [];
  run.resuming = false;
  run.warp = 0;
  if (run.still) {
    run.phase = 'playing';
    run.chrome = true;
    return [enterLevel(run, 0)];
  }
  run.phase = 'flying';
  run.chrome = false;
  return [];
};

export const pickLevel = (run: Run, index: number): RunEvent[] => {
  if (run.phase !== 'start') return [];
  run.target = Math.max(0, index);
  if (index <= 0 || !run.still) return playFromStart(run);
  run.target = 0;
  run.phase = 'wiping';
  run.chrome = true;
  run.wipe = { t: 0, to: index, card: false, swapped: false };
  return [];
};

const ended = (run: Run): RunEvent[] => {
  run.phase = 'ended';
  run.wipe = null;
  return [{ kind: 'ended' }];
};

export const skipToCard = (run: Run): RunEvent[] => {
  if (run.phase === 'start') run.resuming = false;
  if (run.phase === 'start' && !run.still) {
    run.phase = 'finale';
    run.finale = 0;
    return [];
  }
  return run.phase === 'start' || run.phase === 'flying' || (run.startScreen && run.phase === 'opening')
    ? ended(run)
    : [];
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
  run.phase = 'playing';
  run.wipe = null;
  run.finale = 0;
  run.chrome = true;
  return [enterLevel(run, 0)];
};

// PROTOTYPE, not for main: the end screen's "Main menu" goes back to the start screen over Boot.
export const backToStart = (run: Run): RunEvent[] => {
  if (!run.startScreen) return restartRun(run);
  run.phase = run.still ? 'start' : 'returning';
  run.warp = 0;
  run.index = -1;
  run.target = 0;
  run.resuming = false;
  run.wipe = null;
  run.finale = 0;
  run.chrome = false;
  return [{ kind: 'ended' }];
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
      return run.resuming ? [] : [enterLevel(run, run.target)];
    case 'opening':
      run.warp += dt;
      run.chrome = run.warp >= CHROME_AT;
      if (run.warp >= OPEN) {
        run.phase = 'playing';
        run.resuming = false;
      }
      return [];
    case 'returning':
      run.warp += dt;
      if (run.warp >= FLY_IN) {
        run.phase = 'start';
        run.warp = 0;
      }
      return [];
    case 'closing':
      run.warp += dt;
      if (run.warp >= CLOSE) {
        run.phase = 'start';
        run.warp = 0;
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
