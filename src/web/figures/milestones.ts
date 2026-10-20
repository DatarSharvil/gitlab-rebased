export const byMilestoneName = (a: string, b: string): number => a.localeCompare(b, undefined, { numeric: true });

export const milestoneAxis = (...series: [string, number][][]): string[] =>
  [...new Set(series.flatMap((totals) => totals.map(([milestone]) => milestone)))].sort(byMilestoneName);

export const busiestMilestone = (totals: [string, number][]): [string, number] =>
  totals.reduce<[string, number]>((busiest, entry) => (entry[1] > busiest[1] ? entry : busiest), ['', 0]);
