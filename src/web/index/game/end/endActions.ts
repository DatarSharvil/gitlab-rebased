import type { RunPlan } from '../../runPlan';

export type EndAction = 'shareYours' | 'playYourOwn' | 'shareThis' | 'save' | 'archetypes' | 'menu';

export const endActionsOf = ({ privateYear }: Pick<RunPlan, 'privateYear'>, visitor: boolean): EndAction[] => [
  ...(visitor ? (['playYourOwn', 'shareThis'] as const) : (['shareYours'] as const)),
  'save',
  ...(privateYear ? [] : (['archetypes'] as const)),
  'menu',
];
