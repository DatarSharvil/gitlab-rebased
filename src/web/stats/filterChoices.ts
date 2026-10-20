import type { FormSelectOption } from '../components/rebased/formSelect';

export const BY_MONTH_OR_MILESTONE: readonly FormSelectOption<'month' | 'milestone'>[] = [
  { value: 'month', text: 'Month' },
  { value: 'milestone', text: 'Milestone' },
];

export const allOr = (options: readonly string[]): FormSelectOption[] => [
  { value: '', text: 'All' },
  ...options.map((option) => ({ value: option, text: option })),
];
