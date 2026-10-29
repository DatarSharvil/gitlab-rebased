import { smooth } from '../stage';

const COPY_IN = 0.15;
const COPY_OUT = 0.9;

export const copyPresence = (progress: number, reducedMotion: boolean): number =>
  reducedMotion ? 1 : smooth(progress / COPY_IN) * (1 - smooth((progress - COPY_OUT) / (1 - COPY_OUT)));
