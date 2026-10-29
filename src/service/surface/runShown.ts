import { type Gathering, REST } from '~/web/index/meter';
import type { RunState } from '../running/queue';

export const gatheringOf = (run: RunState | undefined): Gathering => {
  if (run === undefined) return REST;
  if (run.state === 'queued') return { kind: 'queued', position: run.position, of: run.of };
  if (run.state === 'running' || run.state === 'waiting') {
    return { kind: 'sets', done: run.sets, of: run.of, held: run.state === 'waiting' };
  }
  if (run.state === 'stored') return { kind: 'whole', of: run.of };
  return { kind: 'stopped' };
};

const twoDigits = (figure: number): string => String(figure).padStart(2, '0');

export const hudOf = (gathering: Gathering): string | undefined => {
  if (gathering.kind === 'queued') return `QUEUE ${twoDigits(gathering.position)}`;
  if (gathering.kind === 'sets') {
    return `${gathering.held ? 'HELD' : 'RECORD SETS'} ${twoDigits(gathering.done)} / ${twoDigits(gathering.of)}`;
  }
  if (gathering.kind === 'whole') return `GATHERED ${twoDigits(gathering.of)} / ${twoDigits(gathering.of)}`;
  return undefined;
};
