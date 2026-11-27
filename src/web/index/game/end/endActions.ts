import type { RunPlan } from '../../runPlan';

export type EndAction = 'shareYours' | 'playYourOwn' | 'shareThis' | 'save' | 'archetypes' | 'menu';

export const endActionsOf = ({ route }: Pick<RunPlan, 'route'>, visitor: boolean): EndAction[] => [
  ...(visitor ? (['playYourOwn', 'shareThis'] as const) : (['shareYours'] as const)),
  'save',
  ...(route === 'private' ? [] : (['archetypes'] as const)),
  'menu',
];
