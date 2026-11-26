import { finishedRun } from './finishedRun';
import type { Remembering } from './kept';
import { leftLevel } from './leftLevel';
import type { RunPlan } from './runPlan';

interface Storages {
  finished: () => Remembering;
  left: () => Remembering;
}

const BROWSER: Storages = { finished: () => localStorage, left: () => sessionStorage };

const nothing = () => undefined;

export const runMemory =
  (reader: string, year: string, storages: Storages = BROWSER) =>
  ({ sample }: Pick<RunPlan, 'sample'>) => {
    const finished = finishedRun(reader, year, storages.finished);
    const left = leftLevel(reader, year, storages.left);
    return sample
      ? { finished: { has: finished.has, mark: nothing }, left: { get: left.get, set: nothing, remove: nothing } }
      : { finished, left };
  };
