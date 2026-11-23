// PROTOTYPE for #573, throwaway: fixture data and a naive top-N split for DiffStatsPrototype.vue.
import type { LanguageSource, LanguageTally } from '../languageTally';

type Record = LanguageSource & { projectFullPath: string };

const GITLAB = 'gitlab-org/gitlab';
const UI = 'gitlab-org/gitlab-ui';
const CLI = 'gitlab-org/cli';

// [file name ending, files authored, projects it appears in]
const AUTHORED: [string, number, string[]][] = [
  ['.ts', 313, [GITLAB, UI]],
  ['.vue', 190, [GITLAB, UI]],
  ['.rb', 160, [GITLAB]],
  ['.js', 120, [GITLAB, UI]],
  ['.md', 85, [GITLAB, UI, CLI]],
  ['.yml', 70, [GITLAB, CLI]],
  ['.scss', 55, [GITLAB, UI]],
  ['.json', 45, [GITLAB, UI, CLI]],
  ['.graphql', 30, [GITLAB]],
  ['.go', 25, [CLI]],
  ['.sh', 20, [GITLAB, CLI]],
  ['.html', 15, [UI]],
  ['.css', 12, [UI]],
  ['.py', 11, [GITLAB]],
  ['.sql', 10, [GITLAB]],
  ['.dockerfile', 9, [GITLAB]],
  ['.toml', 8, [GITLAB]],
  ['.xml', 7, [GITLAB]],
  ['.tf', 6, [GITLAB]],
  ['.mdx', 6, [UI]],
  ['.rs', 5, [GITLAB]],
  ['.java', 4, [GITLAB]],
  ['.kt', 4, [GITLAB]],
  ['.erb', 4, [GITLAB]],
  ['.swift', 3, [GITLAB]],
  ['.lua', 3, [GITLAB]],
  ['.php', 3, [GITLAB]],
  ['', 3, [GITLAB]],
  ['.c', 2, [GITLAB]],
  ['.cpp', 2, [GITLAB]],
  ['.ex', 2, [GITLAB]],
  ['.astro', 2, [UI]],
  ['.proto', 2, [GITLAB]],
  ['.hs', 1, [GITLAB]],
  ['.dart', 1, [GITLAB]],
  ['.r', 1, [GITLAB]],
  ['.svelte', 1, [UI]],
];

const REVIEWED_WEIGHT: Partial<{ [ending: string]: number }> = { '.rb': 2.2, '.go': 4, '.ts': 0.4, '.vue': 0.5 };

const records = (spec: [string, number, string[]][]): Record[] => {
  const byProject = new Map<string, LanguageSource['diffStats']>();
  let seed = 0;
  for (const [ending, count, projects] of spec) {
    for (let index = 0; index < count; index += 1) {
      seed += 1;
      const project = projects[index % projects.length];
      const files = byProject.get(project) ?? [];
      byProject.set(project, files);
      const path = ending === '' ? `dir${index}/Gemfile` : `src/dir${index % 9}/file${index}${ending}`;
      files.push({ path, additions: ((seed * 37) % 140) + 1, deletions: (seed * 17) % 70 });
    }
  }
  return [...byProject].flatMap(([projectFullPath, files]) =>
    Array.from({ length: Math.ceil(files.length / 8) }, (_, chunk) => ({
      projectFullPath,
      diffStats: files.filter((_, index) => index % Math.ceil(files.length / 8) === chunk),
    })),
  );
};

export const PROTOTYPE_DIFFS = {
  publicAuthoredMergeRequests: records(AUTHORED),
  publicReviewedMergeRequests: records(
    AUTHORED.map(([ending, count, projects]): [string, number, string[]] => [
      ending,
      Math.round(count * (REVIEWED_WEIGHT[ending] ?? 0.3)),
      projects,
    ]).filter(([, count]) => count >= 2),
  ),
  publicAssignedMergeRequests: records(AUTHORED.slice(0, 6).map(([e, c, p]) => [e, Math.ceil(c / 10), p])),
};

export const OTHER_COLOR = '#808080';

export interface Split {
  shown: LanguageTally[];
  other?: LanguageTally & { languages: LanguageTally[] };
}

export const splitTop = (tally: LanguageTally[], top: number): Split => {
  if (tally.length <= top + 1) return { shown: tally };
  const named = tally.filter(({ name }) => name !== 'Other');
  const shown = named.slice(0, top);
  const languages = tally.filter((language) => !shown.includes(language));
  const sum = (key: 'files' | 'additions' | 'deletions' | 'lines' | 'share') =>
    languages.reduce((total, language) => total + language[key], 0);
  return {
    shown,
    other: {
      name: 'Other',
      color: OTHER_COLOR,
      files: sum('files'),
      additions: sum('additions'),
      deletions: sum('deletions'),
      lines: sum('lines'),
      share: sum('share'),
      languages,
    },
  };
};
