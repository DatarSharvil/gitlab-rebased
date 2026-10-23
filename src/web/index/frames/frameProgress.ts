import { smooth } from '../stage';

const COPY_IN = 0.15;
const COPY_OUT = 0.9;
const FOIL_STARTS = 0.75;
const FOIL_STOPS = 0.05;

export const copyPresence = (progress: number, reducedMotion: boolean): number =>
  reducedMotion ? 1 : smooth(progress / COPY_IN) * (1 - smooth((progress - COPY_OUT) / (1 - COPY_OUT)));

export const foilPlays = (playing: boolean, presence: number): boolean =>
  playing ? presence >= FOIL_STOPS : presence > FOIL_STARTS;
