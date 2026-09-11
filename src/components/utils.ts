export const formatNumber = (num: number): string => {
  if (num >= 1000000) {
    return `${(num / 1000000).toFixed(1)}M`;
  }
  if (num >= 1000) {
    return `${(num / 1000).toFixed(1)}K`;
  }
  return num.toString();
};

/**
 * A fork's path is its namespace prepended to the canonical path verbatim, so every trailing
 * window of segments is identical between the two and only the first segment tells them apart.
 */
const elide = (fullPath: string): string => {
  const segments = fullPath.split('/');
  if (segments.length <= 3) return fullPath;
  return `${segments[0]}/…/${segments[segments.length - 1]}`;
};

/**
 * Labels a whole option list at once, because being distinct is a property of the set and not of
 * any one path: eliding the middle of `group/team-x/service` and `group/team-y/service` would
 * render two different projects identically, which is the defect this labelling exists to remove.
 */
export const projectLabels = (fullPaths: readonly string[]): Map<string, string> => {
  const labels = new Map(fullPaths.map((fullPath) => [fullPath, elide(fullPath)]));

  const claims = new Map<string, number>();
  for (const label of labels.values()) claims.set(label, (claims.get(label) ?? 0) + 1);

  for (const [fullPath, label] of labels) {
    if ((claims.get(label) ?? 0) > 1) labels.set(fullPath, fullPath);
  }
  return labels;
};

// Naive -s. Every caller passes a literal that takes it.
export const pluralize = (count: number, singular: string): string => `${count} ${singular}${count === 1 ? '' : 's'}`;
