import { type ShallowRef, shallowReadonly, shallowRef } from 'vue';
import { BUILD_TAG, packLog, TUNING, type World } from './world';

export interface Round {
  readonly seed: number;
  readonly build: string;
  readonly log: string;
}

export interface Board {
  readonly leaderboard: string;
  readonly send: ((round: Round) => void) | undefined;
}

const connected = shallowRef<Board>();

export const connectBoard = (board: Board | undefined): void => {
  connected.value = board;
};

export const useBoard = (): Readonly<ShallowRef<Board | undefined>> => shallowReadonly(connected);

export const sendRound = (board: Board | undefined, { seed, log, tuning }: Pick<World, 'seed' | 'log' | 'tuning'>) => {
  if (tuning === TUNING) board?.send?.({ seed, build: BUILD_TAG, log: packLog(log) });
};
