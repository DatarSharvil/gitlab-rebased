export const darkModeChangeEvent = 'dark-mode-change';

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

export const languageMap: Record<string, { name: string; color: string }> = {
  '.js': { name: 'JavaScript', color: '#f7df1e' },
  '.ts': { name: 'TypeScript', color: '#3178c6' },
  '.vue': { name: 'Vue', color: '#41b883' },
  '.py': { name: 'Python', color: '#3776ab' },
  '.rb': { name: 'Ruby', color: '#cc342d' },
  '.go': { name: 'Go', color: '#00add8' },
  '.java': { name: 'Java', color: '#b07219' },
  '.php': { name: 'PHP', color: '#4f5d95' },
  '.css': { name: 'CSS', color: '#563d7c' },
  '.scss': { name: 'SCSS', color: '#c6538c' },
  '.html': { name: 'HTML', color: '#e34c26' },
  '.md': { name: 'Markdown', color: '#083fa1' },
  '.json': { name: 'JSON', color: '#292929' },
  '.yml': { name: 'YAML', color: '#cb171e' },
  '.yaml': { name: 'YAML', color: '#cb171e' },
  '.sh': { name: 'Shell', color: '#89e051' },
  '.sql': { name: 'SQL', color: '#e38c00' },
  '.rs': { name: 'Rust', color: '#dea584' },
  '.cpp': { name: 'C++', color: '#f34b7d' },
  '.c': { name: 'C', color: '#555555' },
  '.zig': { name: 'Zig', color: '#ff0000' },
  '.kt': { name: 'Kotlin', color: '#0099d5' },
  '.swift': { name: 'Swift', color: '#ffac45' },
  '.tsx': { name: 'TSX', color: '#3178c6' },
  '.jsx': { name: 'JSX', color: '#f7df1e' },
  '.mjs': { name: 'JavaScript', color: '#f7df1e' },
  '.lua': { name: 'Lua', color: '#000080' },
  '.node': { name: 'Node.js', color: '#689d6a' },
  '.wasm': { name: 'WebAssembly', color: '#689d6a' },
};

// An unmapped extension falls through to the label, and a label reaches innerHTML through the
// chart's default tooltip. The ETL has already removed every `<`, so this is the second of two
// guards, not the only one: it keeps the residue of an attempt — `x.img src=a onerror=alert(1)>`
// still retains `=`, `(` and `)` — out of the label and falls it back to `Other`. Escaping here
// would be wrong: the same string is also drawn as an SVG text node on the axis, where an entity
// renders literally.
const safeLabel = /^[\w +#-]+$/;

export const languageName = (extension: string): string =>
  languageMap[extension]?.name ?? (safeLabel.test(extension.slice(1)) ? extension.slice(1) : 'Other');
