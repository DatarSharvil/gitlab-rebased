import type { ArchetypeFigures } from '../archetype';
import { archetype } from '../archetype';
import type { FrameCopyText, Phrase } from './frameCopy';

const share = (ratio: number): string =>
  ratio >= 0.8 ? 'Around 4 in 5' : ratio >= 0.7 ? 'Nearly 3 in 4' : ratio >= 0.6 ? 'About 3 in 5' : 'More than half';

const times = (over: number, under: number): string | undefined =>
  under > 0 ? `${(over / under).toFixed(1)}×` : undefined;

export const builderTypeCopy = (figures: ArchetypeFigures): FrameCopyText => {
  const type = archetype(figures);
  if (!type) {
    return {
      headline: ['You’re a ', { figure: 'builder', key: true }, '.'],
      body: [['Every change, review and comment shaped your year.']],
    };
  }
  const { totalAuthoredMRs: authored, totalReviewedMRs: reviewed } = figures;
  const added = figures.totalLinesAdded ?? 0;
  const deleted = figures.totalLinesDeleted ?? 0;
  const line: Record<typeof type.key, readonly Phrase[]> = {
    guardian: [
      { figure: share(reviewed / Math.max(1, reviewed + authored)) },
      ' of the changes you touched were someone else’s, and you looked after them.',
    ],
    mentor: ['For every change you shipped, you reviewed ', { figure: times(reviewed, authored)?.slice(0, -1) }, '.'],
    engine: [
      'You shipped ',
      { figure: authored },
      ' changes, about ',
      { figure: Math.round(authored / 12) },
      ' a month.',
    ],
    pioneer: ['You added ', { figure: times(added, deleted) }, ' more than you removed.'],
    refactorer: ['You removed ', { figure: times(deleted, added) }, ' more than you added.'],
    artisan: [
      'You cleared ',
      { figure: added + deleted > 0 ? `${Math.round((deleted / (added + deleted)) * 100)}%` : undefined },
      ' of the code you touched.',
    ],
  };
  const why: Record<typeof type.key, string> = {
    guardian: 'A Guardian keeps the trunk strong so everyone else can keep growing.',
    mentor: 'A Mentor lifts the whole team by guiding as much as creating.',
    engine: 'An Engine keeps work flowing so the road never stalls.',
    pioneer: 'A Pioneer lays new ground for everyone to walk on.',
    refactorer: 'A Refactorer clears the path so everything runs lighter.',
    artisan: 'An Artisan gives every line a purpose.',
  };
  return { headline: ['You’re ', { figure: type.title, key: true }, '.'], body: [line[type.key], [why[type.key]]] };
};
