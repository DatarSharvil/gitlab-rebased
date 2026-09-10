/** What the two trend charts agree on about milestones, which is the axis order and the busiest one. */

/**
 * Numbered milestones by the number they start with, the rest alphabetically. Sorted as text, `9.0`
 * would land after `17.2`. Only the leading integer is read, so two milestones of one release tie
 * and the sort leaves them in the order they arrived.
 */
export const byMilestoneName = (a: string, b: string): number => {
  const numericA = Number.parseInt(a, 10);
  const numericB = Number.parseInt(b, 10);

  if (!Number.isNaN(numericA) && !Number.isNaN(numericB)) {
    return numericA - numericB;
  }

  return a.localeCompare(b);
};

/** The milestone with the most in it, as a pair the prose reads off directly. */
export const busiestMilestone = (totals: [string, number][]): [string, number] =>
  totals.reduce<[string, number]>((busiest, entry) => (entry[1] > busiest[1] ? entry : busiest), ['', 0]);
