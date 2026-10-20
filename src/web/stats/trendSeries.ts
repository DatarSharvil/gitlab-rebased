import { byMilestoneName } from '../figures/milestones';

export const trendSeries = <Shown extends string>(byRole: Record<Shown, [string | number, number][]>) => {
  const roles = Object.entries(byRole) as [Shown, [string | number, number][]][];
  const categories = [...new Set(roles.flatMap(([, series]) => series.map(([category]) => String(category))))].sort(
    byMilestoneName,
  );

  const data = Object.fromEntries(
    roles.map(([role, series]) => {
      const totals = new Map(series.map(([category, total]) => [String(category), total]));
      return [role, categories.map((category) => totals.get(category) ?? 0)];
    }),
  ) as Record<Shown, number[]>;

  return { categories, data };
};
