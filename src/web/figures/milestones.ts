export const byMilestoneName = (a: string, b: string): number => {
  // Sorted as text, `9.0` would land after `17.2`.
  const numericA = Number.parseInt(a, 10);
  const numericB = Number.parseInt(b, 10);

  if (!Number.isNaN(numericA) && !Number.isNaN(numericB)) {
    return numericA - numericB;
  }

  return a.localeCompare(b);
};

export const busiestMilestone = (totals: [string, number][]): [string, number] =>
  totals.reduce<[string, number]>((busiest, entry) => (entry[1] > busiest[1] ? entry : busiest), ['', 0]);
