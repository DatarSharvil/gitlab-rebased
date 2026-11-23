import type { RunState } from '../running/queue';

export interface ReplayStep {
  readonly after: number;
  readonly run: RunState;
}

const REPLAY_MS = 7000;

const SHORTEST_MS = 400;

const LONGEST_MS = 800;

const sum = (pauses: readonly number[]): number => pauses.reduce((total, pause) => total + pause, 0);

const stretchedToward = (pauses: readonly number[], edge: number, shortfall: number): number[] => {
  const room = sum(pauses.map((pause) => edge - pause));
  const share = room === 0 ? 0 : Math.min(1, shortfall / room);

  return pauses.map((pause) => Math.round(pause + (edge - pause) * share));
};

export const replayOf = (
  stored: Extract<RunState, { state: 'stored' }>,
  random: () => number = Math.random,
): ReplayStep[] => {
  const { of } = stored;
  const sets = Array.from({ length: of + 1 }, (_, done): RunState => ({ state: 'running', sets: done, of }));
  const drawn = sets.map(() => SHORTEST_MS + (LONGEST_MS - SHORTEST_MS) * random());
  const shortfall = REPLAY_MS - sum(drawn);
  const pauses = [0, ...stretchedToward(drawn, shortfall > 0 ? LONGEST_MS : SHORTEST_MS, shortfall)];

  return [...sets, stored].map((run, step) => ({ after: pauses[step] ?? 0, run }));
};
