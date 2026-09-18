import type { StoryFigures } from './storyFigures';

export type PersonalityFigures = Pick<
  StoryFigures,
  'totalAuthoredMRs' | 'totalReviewedMRs' | 'totalLinesAdded' | 'totalLinesDeleted'
>;

export interface CodePersonality {
  title: string;
  emoji: string;
  desc: string;
}

export const codePersonality = (figures: PersonalityFigures): CodePersonality => {
  const { totalAuthoredMRs, totalReviewedMRs, totalLinesAdded, totalLinesDeleted } = figures;
  const ratio = totalReviewedMRs / (totalAuthoredMRs || 1);

  if (ratio > 2) {
    return {
      title: 'The Guardian',
      emoji: '🛡️',
      desc: 'You review more than you write. Quality is your middle name.',
    };
  }
  if (ratio > 1) {
    return { title: 'The Mentor', emoji: '🎓', desc: 'Balanced between creating and guiding. A true team player.' };
  }
  if (totalAuthoredMRs > 100) {
    return { title: 'The Machine', emoji: '🤖', desc: 'Unstoppable productivity. Code flows through your veins.' };
  }
  if (totalLinesAdded > totalLinesDeleted * 2) {
    return { title: 'The Builder', emoji: '🏗️', desc: 'You add more than you remove. Creating new worlds.' };
  }
  if (totalLinesDeleted > totalLinesAdded) {
    return {
      title: 'The Refactorer',
      emoji: '✨',
      desc: 'Less is more. You make code better by making it smaller.',
    };
  }
  return { title: 'The Artisan', emoji: '🎨', desc: 'Balanced and thoughtful. Every line has purpose.' };
};
