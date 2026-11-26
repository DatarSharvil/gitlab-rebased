import type { RunPlan } from '../../runPlan';

export type EndAction = 'shareYours' | 'playYourOwn' | 'shareThis' | 'save' | 'archetypes' | 'ownYear' | 'menu';

export const endActionsOf = ({ route, sample }: Pick<RunPlan, 'route' | 'sample'>, visitor: boolean): EndAction[] => {
  if (sample) return ['ownYear', 'menu'];
  return [
    ...(visitor ? (['playYourOwn', 'shareThis'] as const) : (['shareYours'] as const)),
    'save',
    ...(route === 'private' ? [] : (['archetypes'] as const)),
    'menu',
  ];
};
