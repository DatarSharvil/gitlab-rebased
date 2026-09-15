export const formatNumber = (num: number): string => {
  if (num >= 1000000) {
    return `${(num / 1000000).toFixed(1)}M`;
  }
  if (num >= 1000) {
    return `${(num / 1000).toFixed(1)}K`;
  }
  return num.toString();
};

const elide = (fullPath: string): string => {
  const segments = fullPath.split('/');
  if (segments.length <= 3) return fullPath;
  // A fork's path is its namespace prepended verbatim, so only the first segment tells it from the canonical one.
  return `${segments[0]}/…/${segments[segments.length - 1]}`;
};

export const projectLabels = (fullPaths: readonly string[]): Map<string, string> => {
  const labels = new Map(fullPaths.map((fullPath) => [fullPath, elide(fullPath)]));

  const claims = new Map<string, number>();
  for (const label of labels.values()) claims.set(label, (claims.get(label) ?? 0) + 1);

  for (const [fullPath, label] of labels) {
    // group/team-x/service and group/team-y/service elide alike, so a clash falls back to the full path.
    if ((claims.get(label) ?? 0) > 1) labels.set(fullPath, fullPath);
  }
  return labels;
};

// Naive -s. Every caller passes a literal that takes it.
export const pluralize = (count: number, singular: string): string => `${count} ${singular}${count === 1 ? '' : 's'}`;
