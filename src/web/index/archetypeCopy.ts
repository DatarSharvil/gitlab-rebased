import { formatFigure } from '../components/figureFormat';
import { ARCHETYPE_KEYS, type ArchetypeFigures, type ArchetypeKey, archetype, signalsOf } from './archetype';
import { type LevelCopyText, type Phrase, plural } from './phrases';

const share = (ratio: number): string =>
  ratio >= 0.8
    ? 'Around 4 in 5'
    : ratio >= 0.7
      ? 'Nearly 3 in 4'
      : ratio >= 0.6
        ? 'About 3 in 5'
        : ratio > 0.5
          ? 'More than half'
          : `${Math.round(ratio * 100)}%`;

const signalFigure = (value: number | null | undefined): string | undefined =>
  value === null || value === undefined
    ? undefined
    : formatFigure(value, { decimalPlaces: value >= 10 ? 0 : value >= 1 ? 1 : 2 });

export const archetypeFigures = (figures: ArchetypeFigures): Partial<Record<ArchetypeKey, string>> | null => {
  const signals = signalsOf(figures);
  if (!signals) return null;

  const people = figures.uniqueCollaborators;
  const mergeRequests = figures.totalAuthoredMRs + figures.totalReviewedMRs;
  const lines: Record<ArchetypeKey, (figure: string) => string> = {
    guardian: (figure) => `${figure} reviews per merge request opened`,
    mentor: () =>
      `${formatFigure(people)} ${people === 1 ? 'person' : 'people'} across ${formatFigure(mergeRequests)} ${plural(mergeRequests, 'merge request')}`,
    engine: (figure) => `${figure} merged per active day`,
    pioneer: (figure) => `${figure} lines added per line removed`,
    refactorer: () =>
      `${formatFigure(figures.shrinkingMRs ?? 0)} of ${formatFigure(figures.totalAuthoredMRs)} ${plural(figures.totalAuthoredMRs, 'merge request')} removed more than they added`,
    artisan: (figure) => `${figure} lines per merge request`,
  };
  return Object.fromEntries(
    ARCHETYPE_KEYS.flatMap((key) => {
      const figure = signalFigure(signals[key]);
      return figure === undefined ? [] : [[key, lines[key](figure)]];
    }),
  );
};

export const builderTypeCopy = (figures: ArchetypeFigures): LevelCopyText => {
  const type = archetype(figures);
  if (!type) {
    return {
      headline: ['You’re a ', { figure: 'builder', key: true }, '.'],
      body: [['Every change, review and comment shaped your year.']],
    };
  }
  const { totalAuthoredMRs: authored, totalReviewedMRs: reviewed } = figures;
  const signals = signalsOf(figures);
  const line: Record<typeof type.key, readonly Phrase[]> = {
    guardian: [
      { figure: share(reviewed / Math.max(1, reviewed + authored)) },
      ' of the changes you touched were someone else’s, and you looked after them.',
    ],
    mentor: [
      'You worked with ',
      { figure: figures.uniqueCollaborators },
      ' people across ',
      { figure: authored + reviewed },
      ' changes.',
    ],
    engine: ['You merged ', { figure: signalFigure(signals?.engine) }, ' changes for every day you were active.'],
    pioneer: ['You added ', { figure: signalFigure(signals?.pioneer) }, ' lines for every line you removed.'],
    refactorer: [
      { figure: figures.shrinkingMRs ?? undefined },
      ' of your ',
      { figure: authored },
      ' changes removed more than they added.',
    ],
    artisan: ['Your changes averaged ', { figure: signalFigure(signals?.artisan) }, ' lines.'],
  };
  const why: Record<typeof type.key, string> = {
    guardian: 'A Guardian keeps the trunk strong so everyone else can keep growing.',
    mentor: 'A Mentor lifts the whole team by building alongside it.',
    engine: 'An Engine keeps work flowing so the road never stalls.',
    pioneer: 'A Pioneer lays new ground for everyone to walk on.',
    refactorer: 'A Refactorer clears the path so everything runs lighter.',
    artisan: 'An Artisan gives every line a purpose.',
  };
  return { headline: ['You’re ', { figure: type.title, key: true }, '.'], body: [line[type.key], [why[type.key]]] };
};
