import type { Gathering } from './storyLights';

export type Treatment = 'today' | 'new';

export const TREATMENT_ARG = {
  treatment: { control: 'inline-radio', options: ['today', 'new'] satisfies Treatment[] },
} as const;

const two = (count: number) => String(count).padStart(2, '0');

export const hudOf = (gathering: Gathering): { label: string; figures: string } | undefined => {
  if (gathering.kind === 'queued') return { label: 'Queue', figures: two(gathering.position) };
  if (gathering.kind === 'sets') {
    const figures = `${two(Math.min(gathering.done, gathering.of))} / ${two(gathering.of)}`;
    return { label: gathering.held ? 'Held' : 'Record sets', figures };
  }
  if (gathering.kind === 'whole') {
    return { label: 'Gathered', figures: gathering.of > 0 ? `${two(gathering.of)} / ${two(gathering.of)}` : '' };
  }
  return undefined;
};
