import { formatFigure } from '../components/figureFormat';
import {
  ARCHETYPE_HOW,
  ARCHETYPE_KEYS,
  type Archetype,
  type ArchetypeFigures,
  type ArchetypeKey,
  signalsOf,
} from './archetype';
import { type LevelCopyText, type Phrase, plural } from './phrases';
import type { PlayedRoute } from './runPlan';

const share = (ratio: number): string =>
  ratio >= 0.8 ? 'Around 4 in 5' : ratio >= 0.7 ? 'Nearly 3 in 4' : ratio >= 0.6 ? 'About 3 in 5' : 'More than half';

const signalFigure = (value: number | null | undefined): string | undefined =>
  value === null || value === undefined
    ? undefined
    : formatFigure(value, { decimalPlaces: value >= 10 ? 0 : value >= 1 ? 1 : 2 });

const ratio = (value: number | null): string | undefined => (value ? signalFigure(value) : undefined);

const percent = (ratio: number | null): string | undefined =>
  ratio ? `${Math.max(1, Math.round(ratio * 100))}%` : undefined;

const peopleAcross = (people: number, count: number, one: string, many: string): string =>
  `${formatFigure(people)} ${people === 1 ? 'person' : 'people'} across ${formatFigure(count)} ${count === 1 ? one : many}`;

const commentsAndApprovals = ({ contributionsBy: { commented = 0, approved = 0 } }: ArchetypeFigures): number =>
  commented + approved;

const collaborationFigures = (figures: ArchetypeFigures): Partial<Record<ArchetypeKey, string>> => {
  const signals = signalsOf(figures, 'collaboration');
  const lines: Record<ArchetypeKey, string | undefined> = {
    guardian: ratio(signals.guardian) && `${ratio(signals.guardian)} approvals per issue or merge request opened`,
    mentor:
      ratio(signals.mentor) &&
      peopleAcross(
        figures.uniqueCollaborators,
        commentsAndApprovals(figures),
        'comment or approval',
        'comments and approvals',
      ),
    engine: ratio(signals.engine) && `${ratio(signals.engine)} contributions per active day`,
    pioneer: percent(signals.pioneer) && `${percent(signals.pioneer)} of contributions opened something`,
    refactorer:
      percent(signals.refactorer) && `${percent(signals.refactorer)} of contributions closed or merged something`,
    artisan: percent(signals.artisan) && `${percent(signals.artisan)} of contributions were design changes`,
  };
  return Object.fromEntries(ARCHETYPE_KEYS.flatMap((key) => (lines[key] ? [[key, lines[key]]] : [])));
};

export const archetypeFigures = (figures: ArchetypeFigures, on: PlayedRoute): Partial<Record<ArchetypeKey, string>> => {
  if (on === 'collaboration') return collaborationFigures(figures);
  const signals = signalsOf(figures, 'code');
  const people = figures.uniqueCollaborators;
  const mergeRequests = figures.totalAuthoredMRs + figures.totalReviewedMRs;
  const lines: Record<ArchetypeKey, (figure: string) => string> = {
    guardian: (figure) => `${figure} reviews per merge request opened`,
    mentor: () => peopleAcross(people, mergeRequests, 'merge request', 'merge requests'),
    engine: (figure) => `${figure} merged per active day`,
    pioneer: (figure) => `${figure} lines added per line removed`,
    refactorer: () =>
      `${formatFigure(figures.shrinkingMRs ?? 0)} of ${formatFigure(figures.totalAuthoredMRs)} ${plural(figures.totalAuthoredMRs, 'merge request')} removed more than they added`,
    artisan: (figure) => `${figure} lines per merge request`,
  };
  return Object.fromEntries(
    ARCHETYPE_KEYS.flatMap((key) => {
      const figure = ratio(signals[key]);
      return figure === undefined ? [] : [[key, lines[key](figure)]];
    }),
  );
};

const codeLines = (figures: ArchetypeFigures): Record<ArchetypeKey, readonly Phrase[]> => {
  const { totalAuthoredMRs: authored, totalReviewedMRs: reviewed } = figures;
  const signals = signalsOf(figures, 'code');
  return {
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
    engine: ['You merged ', { figure: signalFigure(signals.engine) }, ' changes for every day you were active.'],
    pioneer: ['You added ', { figure: signalFigure(signals.pioneer) }, ' lines for every line you removed.'],
    refactorer: [
      { figure: figures.shrinkingMRs ?? undefined },
      ' of your ',
      { figure: authored },
      ' changes removed more than they added.',
    ],
    artisan: ['Your changes averaged ', { figure: signalFigure(signals.artisan) }, ' lines.'],
  };
};

const collaborationLines = (figures: ArchetypeFigures): Record<ArchetypeKey, readonly Phrase[]> => {
  const signals = signalsOf(figures, 'collaboration');
  return {
    guardian: [{ figure: ratio(signals.guardian) }, ' approvals for every issue or merge request you opened.'],
    mentor: [
      'You worked with ',
      { figure: figures.uniqueCollaborators || undefined },
      ' people across ',
      { figure: commentsAndApprovals(figures) },
      ' comments and approvals.',
    ],
    engine: ['You made ', { figure: ratio(signals.engine) }, ' contributions for every day you were active.'],
    pioneer: [{ figure: percent(signals.pioneer) }, ' of what you did opened something new.'],
    refactorer: [{ figure: percent(signals.refactorer) }, ' of what you did closed something out.'],
    artisan: [{ figure: percent(signals.artisan) }, ' of what you did was design work.'],
  };
};

const CODE_WHY: Record<ArchetypeKey, string> = {
  guardian: 'A Guardian keeps the trunk strong so everyone else can keep growing.',
  mentor: 'A Mentor lifts the whole team by building alongside it.',
  engine: 'An Engine keeps work flowing so the road never stalls.',
  pioneer: 'A Pioneer lays new ground for everyone to walk on.',
  refactorer: 'A Refactorer clears the path so everything runs lighter.',
  artisan: 'An Artisan gives every line a purpose.',
};

export const PRIVATE_YEAR_WHY = 'An Artisan does careful work, much of it out of sight.';

const WHY: Record<PlayedRoute, Record<ArchetypeKey, string>> = {
  code: CODE_WHY,
  collaboration: { ...CODE_WHY, artisan: 'An Artisan gives every piece a purpose.' },
};

export const builderTypeCopy = (figures: ArchetypeFigures, { key, title, readOn }: Archetype): LevelCopyText => {
  const line = (readOn === 'collaboration' ? collaborationLines : codeLines)(figures)[key];
  return { headline: ['You’re ', { figure: title, key: true }, '.'], body: [line, [WHY[readOn][key]]] };
};

const WORKINGS: Record<PlayedRoute, readonly string[]> = {
  code: [
    'We compare your year with a typical developer’s year. A typical developer reviews about one merge request for every one they open, merges something about every other day they’re active, and adds about two lines of code for every line they remove.',
    'Whatever stands out most in your year picks your archetype. Review three times more than you open, and you’re probably a Guardian.',
  ],
  collaboration: [
    'We compare your year with a typical year of comments, approvals and issues. A typical year has about one approval for every three issues or merge requests opened, about one and a half contributions on each day it’s active, and opens something new in about one contribution of seven.',
    'Whatever stands out most in your year picks your archetype. Make design changes, and you’re probably an Artisan.',
  ],
};

export const archetypePanel = (figures: ArchetypeFigures, on: PlayedRoute) => ({
  how: ARCHETYPE_HOW[on],
  figures: archetypeFigures(figures, on),
  workings: WORKINGS[on],
});
