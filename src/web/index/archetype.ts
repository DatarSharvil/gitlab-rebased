import type { RunCapabilities } from '~/shared/capabilities';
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
  emoji: string;
  desc: string;
}

const ARCHETYPES: Record<ArchetypeKey, Archetype> = {
  guardian: {
    key: 'guardian',
    title: 'The Guardian',
    emoji: '🛡️',
    desc: 'You review more than you write. Quality is your middle name.',
  },
  mentor: {
    key: 'mentor',
    title: 'The Mentor',
    emoji: '🎓',
    desc: 'Balanced between creating and guiding. A true team player.',
  },
  engine: {
    key: 'engine',
    title: 'The Engine',
    emoji: '⚙️',
    desc: 'Unstoppable productivity. Code flows through your veins.',
  },
  pioneer: {
    key: 'pioneer',
    title: 'The Pioneer',
    emoji: '🧭',
    desc: 'You add more than you remove. Creating new worlds.',
  },
  refactorer: {
    key: 'refactorer',
    title: 'The Refactorer',
    emoji: '✨',
    desc: 'Less is more. You make code better by making it smaller.',
  },
  artisan: {
    key: 'artisan',
    title: 'The Artisan',
    emoji: '🎨',
    desc: 'Balanced and thoughtful. Every line has purpose.',
  },
};

const archetypeKey = ({
  totalAuthoredMRs,
  totalReviewedMRs,
  totalLinesAdded,
  totalLinesDeleted,
}: ArchetypeFigures): ArchetypeKey => {
  const ratio = totalReviewedMRs / (totalAuthoredMRs || 1);

  if (ratio > 2) return 'guardian';
  if (ratio > 1) return 'mentor';
  if (totalAuthoredMRs > 100) return 'engine';
  if (totalLinesAdded > totalLinesDeleted * 2) return 'pioneer';
  if (totalLinesDeleted > totalLinesAdded) return 'refactorer';
  return 'artisan';
};

export const archetype = (figures: ArchetypeFigures): Archetype => ARCHETYPES[archetypeKey(figures)];

export const readArchetype = (
  figures: ArchetypeFigures & { capabilities: Pick<RunCapabilities, 'diffStats'> },
): Archetype | null => (figures.capabilities.diffStats ? archetype(figures) : null);
