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
  return `${segments[0]}/…/${segments[segments.length - 1]}`;
};

export const projectLabels = (fullPaths: readonly string[]): Map<string, string> => {
  const labels = new Map(fullPaths.map((fullPath) => [fullPath, elide(fullPath)]));

  const claims = new Map<string, number>();
  for (const label of labels.values()) claims.set(label, (claims.get(label) ?? 0) + 1);

  for (const [fullPath, label] of labels) {
    if ((claims.get(label) ?? 0) > 1) labels.set(fullPath, fullPath);
  }
  return labels;
};

export const pluralize = (count: number, singular: string): string => `${count} ${singular}${count === 1 ? '' : 's'}`;
