import type { StoryFigures } from './storyFigures';

export type ArchetypeFigures = Pick<
  StoryFigures,
  'totalAuthoredMRs' | 'totalReviewedMRs' | 'totalLinesAdded' | 'totalLinesDeleted'
>;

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

const archetypeKey = ({
  totalAuthoredMRs,
  totalReviewedMRs,
  totalLinesAdded,
  totalLinesDeleted,
}: ArchetypeFigures): ArchetypeKey | null => {
  if (totalLinesAdded === null || totalLinesDeleted === null) return null;

  const ratio = totalReviewedMRs / (totalAuthoredMRs || 1);

  if (ratio > 2) return 'guardian';
  if (ratio > 1) return 'mentor';
  if (totalAuthoredMRs > 100) return 'engine';
  if (totalLinesAdded > totalLinesDeleted * 2) return 'pioneer';
  if (totalLinesDeleted > totalLinesAdded) return 'refactorer';
  return 'artisan';
};

export const archetype = (figures: ArchetypeFigures): Archetype | null => {
  const key = archetypeKey(figures);
  return key && { key, title: ARCHETYPE_TITLES[key] };
};
