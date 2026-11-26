import type { ContributionAction } from '~/cli/contributions/contribution_bucketing';
import type { PlayedRoute } from './runPlan';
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
  'contributionsBy',
] as const satisfies readonly (keyof StoryFigures)[];

export type ArchetypeFigures = Pick<StoryFigures, (typeof ARCHETYPE_READS)[number]>;

export const ARCHETYPE_KEYS = ['guardian', 'mentor', 'engine', 'pioneer', 'refactorer', 'artisan'] as const;

export type ArchetypeKey = (typeof ARCHETYPE_KEYS)[number];

export interface Archetype {
  key: ArchetypeKey;
  title: string;
  readOn: PlayedRoute;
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

interface Signal<Read = ArchetypeFigures> {
  how: string;
  numerator: (figures: Read) => number;
  denominator: (figures: Read) => number;
  typical: number;
  spread: number;
  pseudoCount: number;
  leans: 1 | -1;
}

type LinedKey = 'pioneer' | 'refactorer' | 'artisan';

const CODE_SIGNALS: Record<Exclude<ArchetypeKey, LinedKey>, Signal> = {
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
};

const LINED_SIGNALS: Record<LinedKey, Signal<WithLines>> = {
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

const countOf =
  (...actions: ContributionAction[]) =>
  ({ contributionsBy }: ArchetypeFigures): number =>
    actions.reduce((total, action) => total + (contributionsBy[action] ?? 0), 0);

const opened = countOf('issueOpened', 'mergeRequestOpened');
const closed = countOf('issueClosed', 'mergeRequestClosed', 'mergeRequestMerged');
const designed = countOf('design');
const approved = countOf('approved');
const commentedOrApproved = countOf('commented', 'approved');
const contributed = ({ contributionsBy }: ArchetypeFigures): number =>
  Object.values(contributionsBy).reduce((total, count) => total + (count ?? 0), 0);

const COLLABORATION_SIGNALS: Record<ArchetypeKey, Signal> = {
  guardian: {
    how: 'Approves a lot for what they open',
    numerator: approved,
    denominator: opened,
    typical: 0.363,
    spread: 2,
    pseudoCount: 9.07,
    leans: 1,
  },
  mentor: {
    how: 'Works with many people per comment or approval',
    numerator: (f) => f.uniqueCollaborators,
    denominator: commentedOrApproved,
    typical: 0.0829,
    spread: 1.67,
    pseudoCount: 35.1,
    leans: 1,
  },
  engine: {
    how: 'Contributes several times each active day',
    numerator: contributed,
    denominator: (f) => f.activeDays,
    typical: 1.6,
    spread: 1.46,
    pseudoCount: 16.7,
    leans: 1,
  },
  pioneer: {
    how: 'Opens many issues and merge requests',
    numerator: opened,
    denominator: contributed,
    typical: 0.14,
    spread: 1.6,
    pseudoCount: 20,
    leans: 1,
  },
  refactorer: {
    how: 'Closes many issues and merge requests',
    numerator: closed,
    denominator: contributed,
    typical: 0.063,
    spread: 1.6,
    pseudoCount: 17.4,
    leans: 1,
  },
  artisan: {
    how: 'Makes design changes',
    numerator: designed,
    denominator: contributed,
    typical: 0.0215,
    spread: 1.35,
    pseudoCount: 17.4,
    leans: 1,
  },
};

type Lean = Omit<Signal, 'numerator' | 'denominator'>;

const SIGNALS: Record<PlayedRoute, Record<ArchetypeKey, Lean>> = {
  code: { ...CODE_SIGNALS, ...LINED_SIGNALS },
  collaboration: COLLABORATION_SIGNALS,
};

const byKey = <Value>(value: (key: ArchetypeKey) => Value) =>
  Object.fromEntries(ARCHETYPE_KEYS.map((key) => [key, value(key)])) as Record<ArchetypeKey, Value>;

interface Terms {
  numerator: number;
  denominator: number;
}

const termsOf = <Read>({ numerator, denominator }: Signal<Read>, figures: Read): Terms => ({
  numerator: numerator(figures),
  denominator: denominator(figures),
});

const termsEach = <Key extends ArchetypeKey, Read>(signals: Record<Key, Signal<Read>>, figures: Read) =>
  Object.fromEntries(
    Object.entries<Signal<Read>>(signals).map(([key, signal]) => [key, termsOf(signal, figures)]),
  ) as Record<Key, Terms>;

const withLines = (figures: ArchetypeFigures): figures is WithLines =>
  figures.totalLinesAdded !== null && figures.totalLinesDeleted !== null && figures.shrinkingMRs !== null;

const readable = (figures: ArchetypeFigures, on: PlayedRoute): Partial<Record<ArchetypeKey, Terms>> => {
  if (on === 'collaboration') return termsEach(COLLABORATION_SIGNALS, figures);
  const plain = termsEach(CODE_SIGNALS, figures);
  return withLines(figures) ? { ...plain, ...termsEach(LINED_SIGNALS, figures) } : plain;
};

const leanOf = ({ typical, spread, pseudoCount, leans }: Lean, { numerator, denominator }: Terms): number =>
  (leans * Math.log((numerator / typical + pseudoCount) / (denominator + pseudoCount))) / Math.log(spread);

export const ARCHETYPE_HOW: Record<PlayedRoute, Record<ArchetypeKey, string>> = {
  code: byKey((key) => SIGNALS.code[key].how),
  collaboration: byKey((key) => SIGNALS.collaboration[key].how),
};

export const signalsOf = (figures: ArchetypeFigures, on: PlayedRoute): Record<ArchetypeKey, number | null> => {
  const read = readable(figures, on);
  return byKey((key) => {
    const terms = read[key];
    return terms && terms.denominator > 0 ? terms.numerator / terms.denominator : null;
  });
};

export const collaborationTermsOf = (figures: ArchetypeFigures): Record<ArchetypeKey, Terms> =>
  termsEach(COLLABORATION_SIGNALS, figures);

const archetypeKey = (figures: ArchetypeFigures, on: PlayedRoute): ArchetypeKey => {
  const read = readable(figures, on);
  let strongest: ArchetypeKey = 'artisan';
  let most = 0;
  for (const key of ARCHETYPE_KEYS) {
    const terms = read[key];
    const lean = terms ? leanOf(SIGNALS[on][key], terms) : 0;
    if (lean > most) [strongest, most] = [key, lean];
  }
  return strongest;
};

export const archetype = (figures: ArchetypeFigures, on: PlayedRoute): Archetype => {
  const key = archetypeKey(figures, on);
  return { key, title: ARCHETYPE_TITLES[key], readOn: on };
};
