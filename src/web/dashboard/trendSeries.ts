import { MONTH_ABBREVIATIONS } from '../components/months';
import type { FormSelectOption } from '../components/rebased/formSelect';
import { sumBy } from '../figures/sums';

export const byMilestoneName = (a: string, b: string): number => a.localeCompare(b, undefined, { numeric: true });

export type TrendView = 'monthly' | 'milestone';

export const TREND_VIEWS: readonly FormSelectOption<TrendView>[] = [
  { value: 'monthly', text: 'Monthly' },
  { value: 'milestone', text: 'By milestone' },
];

interface TrendReading<Record> {
  view: TrendView;
  dateOf: (record: Record) => string | null | undefined;
  milestoneOf: (record: Record) => string | null | undefined;
  weightOf?: (record: Record) => number;
}

interface Trend<Role extends string> {
  categories: string[];
  data: { [Shown in Role]: number[] };
}

export const trendSeries = <Role extends string, Record>(
  byRole: { [Shown in Role]: Record[] },
  { view, dateOf, milestoneOf, weightOf = () => 1 }: TrendReading<Record>,
): Trend<Role> => {
  const monthly = view === 'monthly';
  const monthOf = (record: Record) => {
    const date = dateOf(record);
    return date ? MONTH_ABBREVIATIONS[new Date(date).getMonth()] : null;
  };
  const totals = (Object.entries<Record[]>(byRole) as [Role, Record[]][]).map(
    ([role, records]) => [role, sumBy(records, monthly ? monthOf : milestoneOf, weightOf)] as const,
  );

  const categories = monthly
    ? MONTH_ABBREVIATIONS
    : [...new Set(totals.flatMap(([, sums]) => [...sums.keys()]))].sort(byMilestoneName);

  return {
    categories,
    data: Object.fromEntries(
      totals.map(([role, sums]) => [role, categories.map((category) => sums.get(category) ?? 0)]),
    ) as Trend<Role>['data'],
  };
};
