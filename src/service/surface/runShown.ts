import { coverStage } from '~/web/index/frames/coverStage';
import type { FrameStage } from '~/web/index/stage';
import type { RunState } from '../running/queue';

export type Gathering =
  | { readonly kind: 'rest' }
  | { readonly kind: 'queued'; readonly position: number; readonly of: number }
  | { readonly kind: 'sets'; readonly done: number; readonly of: number; readonly held: boolean }
  | { readonly kind: 'whole'; readonly of: number }
  | { readonly kind: 'stopped' };

export const REST: Gathering = { kind: 'rest' };

export const showsARun = (gathering: Gathering): gathering is Extract<Gathering, { of: number }> =>
  gathering.kind !== 'rest' && gathering.kind !== 'stopped';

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

const OPENING_FRAME: readonly FrameStage[] = [coverStage()];

export interface Surface {
  hud: string | undefined;
  stages: readonly FrameStage[];
  frame: number;
  progress: number;
}

export const surfaceOf = (gathering: Gathering): Surface => ({
  hud: hudOf(gathering),
  stages: OPENING_FRAME,
  frame: 0,
  progress: 0,
});
