import type { FormSelectOption } from '../components/rebased/formSelect';

export const BY_MONTH_OR_MILESTONE: readonly FormSelectOption<'month' | 'milestone'>[] = [
  { value: 'month', text: 'Month' },
  { value: 'milestone', text: 'Milestone' },
];
