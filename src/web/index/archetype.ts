import type { StoryFigures } from './storyFigures';

export const ARCHETYPE_READS = [
  'totalAuthoredMRs',
  'totalReviewedMRs',
  'totalMergedMRs',
  'totalLinesAdded',
  'totalLinesDeleted',
  'shrinkingMRs',
  'uniqueCollaborators',
  'activeDays',
] as const satisfies readonly (keyof StoryFigures)[];

export type ArchetypeFigures = Pick<StoryFigures, (typeof ARCHETYPE_READS)[number]>;

export const ARCHETYPE_KEYS = ['guardian', 'mentor', 'engine', 'pioneer', 'refactorer', 'artisan'] as const;

export type ArchetypeKey = (typeof ARCHETYPE_KEYS)[number];

export interface Archetype {
  key: ArchetypeKey;
  title: string;
}

export const ARCHETYPE_TITLES: Record<ArchetypeKey, string> = {
  guardian: 'The Guardian',
  mentor: 'The Mentor',
  engine: 'The Engine',
  pioneer: 'The Pioneer',
  refactorer: 'The Refactorer',
  artisan: 'The Artisan',
};

type WithLines = ArchetypeFigures & { totalLinesAdded: number; totalLinesDeleted: number; shrinkingMRs: number };

interface Signal {
  how: string;
  numerator: (figures: WithLines) => number;
  denominator: (figures: WithLines) => number;
  typical: number;
  spread: number;
  pseudoCount: number;
  leans: 1 | -1;
}

const SIGNALS: Record<ArchetypeKey, Signal> = {
  guardian: {
    how: 'Reviews more merge requests than they open',
    numerator: (f) => f.totalReviewedMRs,
    denominator: (f) => f.totalAuthoredMRs,
    typical: 1.1,
    spread: 2.05,
    pseudoCount: 10,
    leans: 1,
  },
  mentor: {
    how: 'Works with many different people',
    numerator: (f) => f.uniqueCollaborators,
    denominator: (f) => f.totalAuthoredMRs + f.totalReviewedMRs,
    typical: 0.3,
    spread: 1.7,
    pseudoCount: 40,
    leans: 1,
  },
  engine: {
    how: 'Merges something almost every active day',
    numerator: (f) => f.totalMergedMRs,
    denominator: (f) => f.activeDays,
    typical: 0.55,
    spread: 2.15,
    pseudoCount: 20,
    leans: 1,
  },
  pioneer: {
    how: 'Adds far more code than they remove',
    numerator: (f) => f.totalLinesAdded,
    denominator: (f) => f.totalLinesDeleted,
    typical: 2.2,
    spread: 1.5,
    pseudoCount: 400,
    leans: 1,
  },
  refactorer: {
    how: 'Often removes more code than they add',
    numerator: (f) => f.shrinkingMRs,
    denominator: (f) => f.totalAuthoredMRs,
    typical: 0.27,
    spread: 1.55,
    pseudoCount: 10,
    leans: 1,
  },
  artisan: {
    how: 'Keeps merge requests small',
    numerator: (f) => f.totalLinesAdded + f.totalLinesDeleted,
    denominator: (f) => f.totalAuthoredMRs,
    typical: 120,
    spread: 1.9,
    pseudoCount: 10,
    leans: -1,
  },
};

const byKey = <Value>(value: (key: ArchetypeKey) => Value) =>
  Object.fromEntries(ARCHETYPE_KEYS.map((key) => [key, value(key)])) as Record<ArchetypeKey, Value>;

const leanOf = ({ numerator, denominator, typical, spread, pseudoCount, leans }: Signal, figures: WithLines): number =>
  (leans * Math.log((numerator(figures) / typical + pseudoCount) / (denominator(figures) + pseudoCount))) /
  Math.log(spread);

const withLines = (figures: ArchetypeFigures): figures is WithLines =>
  figures.totalLinesAdded !== null && figures.totalLinesDeleted !== null && figures.shrinkingMRs !== null;

export const ARCHETYPE_HOW = byKey((key) => SIGNALS[key].how);

export const signalsOf = (figures: ArchetypeFigures): Record<ArchetypeKey, number | null> | null => {
  if (!withLines(figures)) return null;

  return byKey((key) => {
    const { numerator, denominator } = SIGNALS[key];
    return denominator(figures) > 0 ? numerator(figures) / denominator(figures) : null;
  });
};

const archetypeKey = (figures: ArchetypeFigures): ArchetypeKey | null => {
  if (!withLines(figures)) return null;

  let strongest: ArchetypeKey = 'artisan';
  let most = leanOf(SIGNALS.artisan, figures);
  for (const key of ARCHETYPE_KEYS) {
    const lean = leanOf(SIGNALS[key], figures);
    if (lean > most) [strongest, most] = [key, lean];
  }
  return strongest;
};

export const archetype = (figures: ArchetypeFigures): Archetype | null => {
  const key = archetypeKey(figures);
  return key && { key, title: ARCHETYPE_TITLES[key] };
};
