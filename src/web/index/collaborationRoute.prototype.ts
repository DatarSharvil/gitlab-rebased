// PROTOTYPE, not for merging: what the collaboration route feels like to play. Storybook only.
import type { ContributionAction } from '~/cli/contributions/contribution_bucketing';
import { rng } from '~/shared/seededRandom';
import { formatFigure } from '../components/figureFormat';
import { MONTH_ABBREVIATIONS, MONTHS, peakOf } from '../components/months';
import { ON_GITLAB_COM } from '../figures/achievementFixtures';
import { ARCHETYPE_TITLES, type ArchetypeKey } from './archetype';
import { FIXTURE_YEAR, READ_ON, type StoryFixture } from './figureFixtures';
import { LEVEL_PLANS, type LevelPlan } from './game/levelPlans';
import { duoBayRoute } from './game/levels/duoBayRoute';
import { type StudioLeads, studio } from './game/studio.prototype';
import { bootCopy, dayOfYear, type LevelCopy } from './levelCopy';
import { beaconsOf, bundleOf, objectsOf } from './levelObjects';
import { counted, type Phrase, plural } from './phrases';
import { type StoryFigures, type StorySources, storyFigures } from './storyFigures';
import {
  bundled,
  type LevelId,
  levelCopyShown,
  monthLinesOf,
  type StoryContext,
  type StoryLevel,
  storyLevels,
  type TallyNoun,
  type TallyNouns,
} from './storyLevels';
import { storyYear } from './storyYear';

/** The field the schema change would add: today a contribution is published as date and action alone. */
interface FakedContribution {
  createdAt: string;
  action: ContributionAction;
  project: string;
}

interface OpenedIssue {
  createdAt: string;
  closedAt: string | null;
  title: string;
  project: string;
  commentCounts: { author: string; numberOfComments: number }[];
}

type Plan = Partial<Record<ContributionAction, number>>;

const PROJECTS: Record<string, Plan> = {
  'lantern-ui': { commented: 150, approved: 34, issueOpened: 9, design: 4, mergeRequestOpened: 1, issueClosed: 4 },
  'harbor-docs': { commented: 170, approved: 10, issueOpened: 3, design: 1, issueClosed: 1 },
  orchard: { commented: 70, approved: 14, issueOpened: 4, design: 1, issueClosed: 1 },
  'tidewater-api': { commented: 45, approved: 9, issueOpened: 3, issueClosed: 1 },
  'meadow-cli': { commented: 30, approved: 6, issueOpened: 3 },
  quarry: { commented: 18, approved: 4, issueOpened: 2, issueClosed: 1 },
  kiln: { commented: 10, approved: 2, issueOpened: 1 },
  'signal-garden': { commented: 7, approved: 1 },
};

const COMMENTS_BY_MONTH = [30, 38, 52, 44, 41, 36, 22, 28, 61, 55, 47, 46];
const DAYS_BY_MONTH = [12, 14, 18, 15, 16, 15, 8, 11, 12, 17, 16, 13];
const DESIGN_MONTHS = [1, 3, 3, 8, 8, 10];
const MERGE_REQUEST_MONTH = 8;
const HOURS = [9, 10, 10, 11, 13, 14, 14, 15, 15, 15, 16, 16, 17, 19];

const PEOPLE = [
  'tomas.ferreira',
  'ada.mwangi',
  'jun.park',
  'elif.demir',
  'oskar.berg',
  'priyanka.nair',
  'lucas.moreau',
  'zara.ahmed',
  'kofi.mensah',
  'ines.vidal',
  'mateo.ruiz',
  'hanne.olsen',
  'yuki.mori',
];

const ISSUE_TITLES = [
  'Empty states for the pipeline editor',
  'Spacing tokens drift between docs and components',
  'Audit focus rings on dark backgrounds',
  'Illustrations for the onboarding checklist',
  'Settings page: group related toggles',
  'Contrast of disabled buttons',
  'Truncation rules for long project names',
  'Motion guidelines for toasts',
];

const random = rng(2026);

const shuffled = <T>(items: T[]): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
};

const CUMULATIVE = COMMENTS_BY_MONTH.map((_, m) => COMMENTS_BY_MONTH.slice(0, m + 1).reduce((a, b) => a + b, 0));
const ALL_COMMENTS = CUMULATIVE[11] ?? 1;

const monthAt = (index: number, of: number) => CUMULATIVE.findIndex((upTo) => upTo / ALL_COMMENTS > (index + 0.5) / of);

const weekdaysOf = (month: number) => {
  const days: string[] = [];
  for (let day = 1; day <= 31; day++) {
    const date = new Date(Date.UTC(Number(FIXTURE_YEAR), month, day));
    if (date.getUTCMonth() !== month) break;
    if (![0, 6].includes(date.getUTCDay())) days.push(date.toISOString().slice(0, 10));
  }
  return days;
};

const ACTIVE_DAYS = DAYS_BY_MONTH.map((count, month) => {
  const weekdays = weekdaysOf(month);
  return Array.from(
    { length: count },
    (_, k) => weekdays[Math.min(weekdays.length - 1, Math.round(((k + 0.5) * weekdays.length) / count))] as string,
  );
});

const at = (day: string) => {
  const hour = HOURS[Math.floor(random() * HOURS.length)] ?? 14;
  const minute = Math.floor(random() * 60);
  return `${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`;
};

const anyDayIn = (month: number) => {
  const days = ACTIVE_DAYS[month] ?? [];
  return days[Math.floor(random() * days.length)] as string;
};

const projectsFor = (action: ContributionAction) =>
  shuffled(
    Object.entries(PROJECTS).flatMap(([project, plan]) => Array.from({ length: plan[action] ?? 0 }, () => project)),
  );

const spread = (action: ContributionAction): FakedContribution[] => {
  const projects = projectsFor(action);
  const seen = new Map<number, number>();
  return projects.map((project, index) => {
    const month = monthAt(index, projects.length);
    const nth = seen.get(month) ?? 0;
    seen.set(month, nth + 1);
    const days = ACTIVE_DAYS[month] ?? [];
    const day = action === 'commented' ? (days[nth % days.length] as string) : anyDayIn(month);
    return { createdAt: at(day), action, project };
  });
};

const placed = (action: ContributionAction, months: number[]): FakedContribution[] =>
  projectsFor(action).map((project, i) => ({ createdAt: at(anyDayIn(months[i] ?? 0)), action, project }));

const CONTRIBUTIONS: FakedContribution[] = [
  ...spread('commented'),
  ...spread('approved'),
  ...spread('issueOpened'),
  ...spread('issueClosed'),
  ...placed('design', DESIGN_MONTHS),
  ...placed('mergeRequestOpened', [MERGE_REQUEST_MONTH]),
].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

const ISSUES: OpenedIssue[] = CONTRIBUTIONS.filter(({ action }) => action === 'issueOpened').map(
  ({ createdAt, project }, i) => ({
    createdAt,
    closedAt: null,
    title: ISSUE_TITLES[i % ISSUE_TITLES.length] as string,
    project,
    commentCounts: [0, 1, 2].map((k) => ({
      author: PEOPLE[(i * 3 + k) % PEOPLE.length] as string,
      numberOfComments: 1 + ((i + k) % 4),
    })),
  }),
);

const dayBefore = (iso: string) => new Date(Date.parse(iso) - 86_400_000).toISOString();

const mergeRequestOpened = CONTRIBUTIONS.find(({ action }) => action === 'mergeRequestOpened');

const SOURCES: Omit<StorySources, 'username' | 'joinedAt'> = {
  authoredMergeRequests: {
    publicMergeRequests: mergeRequestOpened
      ? [
          {
            createdAt: mergeRequestOpened.createdAt,
            mergedAt: null,
            projectId: mergeRequestOpened.project,
            projectName: mergeRequestOpened.project,
            title: 'Update empty state illustrations',
            totalLinesAdded: 0,
            totalLinesDeleted: 0,
            reviewerUsernames: ['tomas.ferreira', 'ada.mwangi'],
            commitCounts: [],
            commentCounts: [{ author: 'tomas.ferreira', numberOfComments: 4 }],
          },
        ]
      : [],
    privateMergeRequests: [],
  },
  reviewedMergeRequests: {
    publicMergeRequests: CONTRIBUTIONS.filter(({ action }) => action === 'approved').map(({ createdAt }, i) => ({
      createdAt: dayBefore(createdAt),
      authorUsername: PEOPLE[i % 11] as string,
      commentCounts: [],
    })),
    privateMergeRequests: [],
  },
  issues: { publicIssues: ISSUES, privateIssues: [] },
  epics: { publicEpics: [], privateEpics: [] },
  contributions: { publicContributions: CONTRIBUTIONS, privateContributions: [] },
  awards: {
    publicAwards: [
      { name: 'Great mentor', groupFullPath: 'design-guild/awards', createdAt: `${FIXTURE_YEAR}-04-14T09:00:00Z` },
      { name: 'Great mentor', groupFullPath: 'design-guild/awards', createdAt: `${FIXTURE_YEAR}-09-22T09:00:00Z` },
      { name: 'Docs hero', groupFullPath: 'design-guild/awards', createdAt: `${FIXTURE_YEAR}-06-03T09:00:00Z` },
    ],
    privateAwards: [],
  },
  instanceUrl: ON_GITLAB_COM,
};

const SUBJECT: StoryFixture['subject'] = {
  id: '120',
  username: 'mira.castellanos',
  name: 'Mira Castellanos',
  avatarUrl: null,
  webUrl: 'https://gitlab.example/mira.castellanos',
  joinedAt: '2020-03-09T09:00:00Z',
  bio: '',
};

export const DESIGNER: StoryFixture = {
  subject: SUBJECT,
  sources: SOURCES,
  figures: storyFigures(
    storyYear(
      { ...SOURCES, username: SUBJECT.username, joinedAt: SUBJECT.joinedAt },
      FIXTURE_YEAR,
      { diffStats: true },
      READ_ON,
    ),
  ),
};

export const DESIGNER_CONTEXT: StoryContext = { reader: SUBJECT, gitlabYear: FIXTURE_YEAR };

interface ProjectWork {
  name: string;
  contributions: number;
  comments: number;
}

export interface CollaborationFigures {
  code: StoryFigures;
  contributions: number;
  activeDays: number;
  comments: number;
  approvals: number;
  designs: number;
  issuesOpened: number;
  opened: number;
  closed: number;
  people: number;
  first: FakedContribution | null;
  firstOpened: { createdAt: string; title: string; project: string } | null;
  projects: ProjectWork[];
  monthly: { contributions: number[]; activeDays: number[]; comments: number[] };
}

const count = (events: readonly FakedContribution[], ...actions: ContributionAction[]) =>
  events.filter(({ action }) => actions.includes(action)).length;

const monthOf = ({ createdAt }: { createdAt: string }) => Number(createdAt.slice(5, 7)) - 1;

export const collaborationFigures = (
  code: StoryFigures,
  contributions: readonly FakedContribution[],
  issues: readonly OpenedIssue[],
): CollaborationFigures => {
  const events = contributions.filter(({ createdAt }) => createdAt.startsWith(FIXTURE_YEAR));
  const byProject = new Map<string, ProjectWork>();
  const monthly = { contributions: Array(12).fill(0), activeDays: Array(12).fill(0), comments: Array(12).fill(0) };
  const days = new Set<string>();
  for (const event of events) {
    const work = byProject.get(event.project) ?? { name: event.project, contributions: 0, comments: 0 };
    work.contributions += 1;
    if (event.action === 'commented') work.comments += 1;
    byProject.set(event.project, work);
    monthly.contributions[monthOf(event)] += 1;
    if (event.action === 'commented') monthly.comments[monthOf(event)] += 1;
    const day = event.createdAt.slice(0, 10);
    if (!days.has(day)) monthly.activeDays[monthOf(event)] += 1;
    days.add(day);
  }
  const first = [...issues].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  return {
    code,
    contributions: code.contributions,
    activeDays: code.activeDays,
    comments: count(events, 'commented'),
    approvals: count(events, 'approved'),
    designs: count(events, 'design'),
    issuesOpened: count(events, 'issueOpened'),
    opened: count(events, 'issueOpened', 'mergeRequestOpened'),
    closed: count(events, 'issueClosed', 'mergeRequestClosed', 'mergeRequestMerged'),
    people: code.uniqueCollaborators,
    first: events[0] ?? null,
    firstOpened: first ? { createdAt: first.createdAt, title: first.title, project: first.project } : null,
    projects: [...byProject.values()],
    monthly,
  };
};

export const DESIGNER_FIGURES = collaborationFigures(DESIGNER.figures, CONTRIBUTIONS, ISSUES);

export type FirstStep = 'any contribution' | 'first issue opened';
export type Rank = 'contributions' | 'comments';
export type PerMonth = 'contributions' | 'active days';
export type ClassTally = 'comments and approvals' | 'the class signal';

export interface RouteChoices {
  first: FirstStep;
  rank: Rank;
  perMonth: PerMonth;
  studioLeads: StudioLeads;
  studioAfter: LevelId;
  archetype: ArchetypeKey;
  tally: ClassTally;
}

export const DEFAULT_CHOICES: RouteChoices = {
  first: 'any contribution',
  rank: 'contributions',
  perMonth: 'contributions',
  studioLeads: 'approvals',
  studioAfter: 'boardwalk',
  archetype: 'guardian',
  tally: 'comments and approvals',
};

const padded = (n: number, width = 3) => String(n).padStart(width, '0');

const noun = (one: string, many = `${one}s`): TallyNoun => ({ one, many });

const nounOf = (n: number, { one, many }: TallyNoun) => (Math.abs(n) === 1 ? one : many);

const dateOf = (iso: string) => `${MONTH_ABBREVIATIONS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;

const DAYS = (iso: string) => {
  const year = Number(iso.slice(0, 4));
  return (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
};

const FIRST_STEPS: Record<ContributionAction, { a: string; tally: string }> = {
  commented: { a: 'a comment', tally: 'Comment' },
  approved: { a: 'an approval', tally: 'Approval' },
  issueOpened: { a: 'an issue you opened', tally: 'Issue' },
  issueClosed: { a: 'an issue you closed', tally: 'Issue closed' },
  mergeRequestOpened: { a: 'a merge request you opened', tally: 'Merge request' },
  mergeRequestMerged: { a: 'a merge', tally: 'Merge' },
  mergeRequestClosed: { a: 'a merge request you closed', tally: 'Merge request closed' },
  pushed: { a: 'a push', tally: 'Push' },
  design: { a: 'a design', tally: 'Design' },
};

type Built = Omit<StoryLevel, 'hud'>;

const firstStep = (f: CollaborationFigures, choice: FirstStep): Built | null => {
  if (choice === 'first issue opened') {
    const opened = f.firstOpened;
    if (!opened) return null;
    return {
      id: 'first-commit',
      name: 'First contribution',
      objective: 'Trace the first signal',
      code: `EVT/DAY-${padded(dayOfYear(opened.createdAt.slice(0, 10)))}`,
      stone: opened.createdAt.slice(5, 10).replace('-', '/'),
      copy: {
        arrival: {
          headline: ['You opened the year on ', { figure: dateOf(opened.createdAt) }],
          body: [
            ['Your first issue was ', { figure: `“${opened.title}”` }, ', in ', { figure: opened.project }, '.'],
            ['Everything after traces back to it.'],
          ],
        },
        tally: [
          ['Issue'],
          ['day ', { figure: dayOfYear(opened.createdAt.slice(0, 10)) }, ` of ${DAYS(opened.createdAt)}`],
          ['“', { figure: opened.title }, '”'],
        ],
      },
    };
  }
  const first = f.first;
  if (!first) return null;
  const step = FIRST_STEPS[first.action];
  return {
    id: 'first-commit',
    name: 'First contribution',
    objective: 'Trace the first signal',
    code: `EVT/DAY-${padded(dayOfYear(first.createdAt.slice(0, 10)))}`,
    stone: first.createdAt.slice(5, 10).replace('-', '/'),
    copy: {
      arrival: {
        headline: ['Your year began on ', { figure: dateOf(first.createdAt) }],
        body: [
          ['Your first step was ', { figure: step.a }, ' in ', { figure: first.project }, '.'],
          ['Everything after traces back to it.'],
        ],
      },
      tally: [
        [step.tally],
        ['day ', { figure: dayOfYear(first.createdAt.slice(0, 10)) }, ` of ${DAYS(first.createdAt)}`],
        [{ figure: first.project }],
      ],
    },
  };
};

const boardwalk = (f: CollaborationFigures): Built | null => {
  const { comments } = f;
  if (comments === 0) return null;
  const planks = objectsOf('plank', comments);
  const copy: LevelCopy = {
    arrival: {
      headline: ['You left ', { figure: comments }, ` ${plural(comments, 'comment')}`],
      body:
        comments === 1
          ? [['It moved a conversation forward.'], ['One plank, and the way across.']]
          : [['Each one moved a conversation forward.'], ['One plank each, all the way across.']],
    },
    payoff: {
      headline: ['You left ', { figure: comments, key: true }, ` ${plural(comments, 'comment')}`],
      body: [['That’s how the work got decided.'], ['Behind you, the way is lit.']],
    },
    counter: { total: comments, unit: 'planks laid' },
  };
  return {
    id: 'boardwalk',
    name: 'Boardwalk',
    objective: 'Lay the boardwalk',
    code: `CMT/${padded(comments)}`,
    copy: bundled(copy, {
      objects: {},
      bundles: [{ per: planks.per, object: 'plank' }],
      unit: plural(comments, 'comment'),
    }),
    objects: { planks: { ...planks, monthLines: monthLinesOf(f.monthly.comments, planks) } },
  };
};

const studioLevel = (f: CollaborationFigures, leads: StudioLeads): Built | null => {
  const { approvals, designs } = f;
  if (approvals === 0 && designs === 0) return null;
  const stamps = bundleOf(approvals, 60);
  const easels = bundleOf(designs, 10);
  const stampLine: Phrase[][] = approvals > 0 ? [['A stamp on the sheet for every change you signed off.']] : [];
  const easelLine: Phrase[][] = designs > 0 ? [['An easel for every design you put up.']] : [];
  const approvalsLead = leads === 'approvals' ? approvals > 0 : designs === 0;
  const approvalsNamed = { figure: counted(approvals, 'approval') };
  const designsNamed = { figure: counted(designs, 'design') };
  const copy: LevelCopy = approvalsLead
    ? {
        arrival: {
          headline: [{ ...approvalsNamed, key: true }, ...(designs > 0 ? [', ', designsNamed] : [])],
          body: [...stampLine, ...easelLine],
        },
        payoff: {
          headline: [{ figure: approvals, key: true }, ` ${plural(approvals, 'sign-off')}`],
          body: [
            [approvals === 1 ? 'It carries your yes.' : 'Every one of them carries your yes.'],
            ...(designs > 0 ? [[designsNamed, ' on the easels, all yours.']] : []),
          ],
        },
        counter: { total: approvals, unit: 'stamped' },
      }
    : {
        arrival: {
          headline: [{ ...designsNamed, key: true }, ...(approvals > 0 ? [', ', approvalsNamed] : [])],
          body: [...easelLine, ...stampLine],
        },
        payoff: {
          headline: [{ figure: designs, key: true }, ` ${plural(designs, 'design')}, all hung`],
          body: [
            ['Every one of them out where people could see it.'],
            ...(approvals > 0 ? [[approvalsNamed, ' stamped beside them.']] : []),
          ],
        },
        counter: { total: designs, unit: 'hung' },
      };
  const bundle = approvalsLead
    ? { per: stamps.per, object: 'stamp', unit: plural(approvals, 'approval') }
    : { per: easels.per, object: 'easel', unit: plural(designs, 'design') };
  return {
    id: 'studio',
    name: 'The studio',
    objective: 'Sign it off',
    code: approvalsLead ? `APR/${padded(approvals)}` : `DSN/${padded(designs)}`,
    copy: bundled(copy, { objects: {}, bundles: [bundle], unit: bundle.unit }),
    objects: { stamps, easels: { ...easels, lit: 0 } },
  };
};

const ranked = (f: CollaborationFigures, rank: Rank) =>
  [...f.projects]
    .map((p) => ({ name: p.name, count: rank === 'contributions' ? p.contributions : p.comments }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

const RANK_NOUN: Record<Rank, TallyNoun> = { contributions: noun('contribution'), comments: noun('comment') };

const camp = (f: CollaborationFigures, rank: Rank): Built | null => {
  const projects = ranked(f, rank);
  const top = projects[0];
  if (!top) return null;
  const all = projects.reduce((sum, p) => sum + p.count, 0);
  const each = RANK_NOUN[rank];
  const blocks = objectsOf('block', all);
  const everyOne = top.count >= all;
  const copy: LevelCopy = {
    arrival: {
      headline: ['You made camp in ', { figure: top.name, key: true }],
      body: [
        everyOne
          ? ['Every one of your ', { figure: all }, ` ${nounOf(all, each)} happened here.`]
          : [{ figure: top.count }, ' of your ', { figure: all }, ` ${nounOf(all, each)} happened here.`],
      ],
    },
    payoff: {
      headline: [{ figure: top.count, key: true }, ' of ', { figure: all }, ` ${nounOf(all, each)} landed here`],
      body: [
        [`${top.name} is where you spent most of the year.`],
        ...(everyOne ? [] : [['The rest went to other projects.']]),
      ],
    },
    counter: { total: top.count, unit: 'lit here' },
  };
  return {
    id: 'camp',
    name: 'Camp',
    objective: 'Make camp',
    code: `BASE/${padded(top.count)}`,
    copy: bundled(copy, { objects: {}, bundles: [{ per: blocks.per, object: 'block' }] }),
    objects: { blocks: { ...blocks, lit: Math.ceil(top.count / blocks.per) } },
    sign: top.name,
  };
};

const beacons = (f: CollaborationFigures, rank: Rank): Built | null => {
  const others = ranked(f, rank).slice(1);
  if (others.length === 0) return null;
  const n = others.length;
  const each = RANK_NOUN[rank];
  const first = others[0] as { name: string; count: number };
  const pillars = objectsOf('pillar', n);
  const copy: LevelCopy = {
    arrival: {
      headline: [{ figure: n, key: true }, ` more ${plural(n, 'project')}`],
      body:
        n === 1
          ? [
              ['One other place you worked.'],
              [`${first.name} burns with ${formatFigure(first.count)} ${nounOf(first.count, each)}.`],
            ]
          : [
              [`A beacon for each of them, as tall as the ${each.many} you left there.`],
              [`${first.name} burns brightest, with ${formatFigure(first.count)} ${nounOf(first.count, each)}.`],
            ],
    },
    payoff: {
      headline: [{ figure: counted(n, 'beacon'), key: true }, n === 1 ? ', lit' : ', all lit'],
      body: [['Every project you walked into this year, burning as tall as the work you left in it.']],
    },
    counter: { total: n, unit: 'beacons lit' },
  };
  return {
    id: 'beacons',
    name: 'Beacons',
    objective: 'Light the beacons',
    code: `PRJ/${padded(n)}`,
    copy: bundled(copy, {
      objects: {},
      bundles: [{ per: pillars.per, object: 'beacon' }],
      unit: plural(n, 'project'),
    }),
    objects: {
      pillars,
      beacons: beaconsOf(
        others.map(({ name, count: c }) => ({ name, merged: c })),
        pillars.per,
      ),
    },
    noun: each,
  };
};

const MONTH_NOUN: Record<PerMonth, TallyNoun> = { contributions: noun('contribution'), 'active days': noun('day') };

const monthlyOf = (f: CollaborationFigures, perMonth: PerMonth) =>
  perMonth === 'contributions' ? f.monthly.contributions : f.monthly.activeDays;

const bigClimb = (f: CollaborationFigures, perMonth: PerMonth): Built | null => {
  const months = monthlyOf(f, perMonth);
  const peak = peakOf(months);
  if (!peak) return null;
  const each = MONTH_NOUN[perMonth];
  return {
    id: 'big-climb',
    name: 'The big climb',
    objective: 'Find the peak month',
    code: `PK/${padded(peak.month + 1, 2)}`,
    copy: {
      arrival: {
        headline: ['Which month was your big climb?'],
        body: [
          [
            perMonth === 'contributions'
              ? 'Twelve stones, January to December, each as tall as your contributions that month.'
              : 'Twelve stones, January to December, each as tall as the days you were active that month.',
          ],
          ['The tallest is your big climb.'],
        ],
      },
      payoff: {
        headline: ['Then came ', { figure: MONTHS[peak.month], key: true }, ', your big climb'],
        body: [
          peak.pace != null && peak.pace > 1
            ? [
                { figure: peak.merged },
                ` ${nounOf(peak.merged, each)}, `,
                { figure: `${peak.pace}×` },
                ' your usual pace.',
              ]
            : [{ figure: peak.merged }, ` ${nounOf(peak.merged, each)}, your busiest month.`],
          ['Every other month fits in its shadow.'],
        ],
      },
      counter: { total: 12, unit: 'months read' },
    },
    months,
    noun: each,
  };
};

const complex = (f: CollaborationFigures): Built | null => {
  const projects = f.projects.length;
  if (projects === 0) return null;
  const others = projects - 1;
  const top = ranked(f, 'contributions')[0]?.name ?? 'your top project';
  const named = f.people > 0 ? `${formatFigure(f.people)} ${f.people === 1 ? 'person' : 'people'}` : undefined;
  const along = [
    ...(f.issuesOpened > 0 ? [counted(f.issuesOpened, 'issue')] : []),
    ...(f.approvals > 0 ? [counted(f.approvals, 'approval')] : []),
  ];
  const linked = 'All of it linked by the conversations you were in';
  const litInWindows: Phrase[] = [{ figure: named }, ' lit in the windows.'];
  return {
    id: 'complex',
    name: 'The complex',
    objective: 'Light the network',
    code: `NET/${padded(projects + f.people)}`,
    copy: {
      arrival: {
        headline: [
          { figure: counted(projects, 'project'), key: true },
          ...(named ? ['. ', { figure: named, key: true }] : []),
          '.',
        ],
        body: [
          along.length === 0
            ? [`${linked}.`]
            : [
                `${linked}: `,
                ...along.flatMap((figure, i): Phrase[] => [...(i ? [', '] : []), { figure }]),
                ' along the way.',
              ],
        ],
      },
      payoff:
        others === 0
          ? { headline: [{ figure: 'One', key: true }, ' project, all of it yours.'], body: [litInWindows] }
          : {
              headline: [{ figure: counted(projects, 'project'), key: true }, ', one network'],
              body: [litInWindows, [`Every line leads back to ${top}.`]],
            },
      ...(others > 0 && { counter: { total: others, unit: 'projects linked' } }),
    },
    place: { network: { towers: others, people: f.people } },
  };
};

const canal = (f: CollaborationFigures, perMonth: PerMonth): Built | null => {
  const months = monthlyOf(f, perMonth);
  const peak = peakOf(months);
  if (!peak) return null;
  const total = perMonth === 'contributions' ? f.contributions : f.activeDays;
  return {
    id: 'canal',
    name: 'The canal',
    objective: 'Follow the canal',
    code: 'MAIN/HEAD',
    copy: {
      arrival: { headline: [], body: [] },
      payoff: {
        headline: ['Everything flows to ', { figure: 'main', key: true }],
        body: [
          [{ figure: total }, ` ${nounOf(total, MONTH_NOUN[perMonth])}, all flowing the same way.`],
          [{ figure: MONTHS[peak.month] }, ' ran deepest: your busiest month.'],
        ],
      },
      counter: { total: 12, unit: 'months flowing' },
      tally: [[{ figure: f.approvals || undefined }, ` ${plural(f.approvals, 'approval')}`], ['one head']],
    },
    place: { canal: { depths: months.map((m) => m / peak.merged) } },
  };
};

const CLASS_CODES: Record<ArchetypeKey, string> = {
  guardian: 'GRD',
  mentor: 'MNT',
  engine: 'ENG',
  pioneer: 'PNR',
  refactorer: 'RFC',
  artisan: 'ART',
};

const WHY: Record<ArchetypeKey, string> = {
  guardian: 'A Guardian keeps the trunk strong so everyone else can keep growing.',
  mentor: 'A Mentor lifts the whole team by building alongside it.',
  engine: 'An Engine keeps work flowing so the road never stalls.',
  pioneer: 'A Pioneer lays new ground for everyone to walk on.',
  refactorer: 'A Refactorer clears the path so everything runs lighter.',
  artisan: 'An Artisan gives every piece a purpose.',
};

const ratio = (a: number, b: number) => (b > 0 ? formatFigure(a / b, { decimalPlaces: 1 }) : undefined);

const percent = (a: number, b: number) => (b > 0 ? `${Math.max(1, Math.round((a / b) * 100))}%` : undefined);

interface ClassSignal {
  line: Phrase[];
  tally: [number, TallyNoun, number, TallyNoun];
}

const events = (f: CollaborationFigures) => f.comments + f.approvals + f.designs + f.opened + f.closed;

const SIGNALS: Record<ArchetypeKey, (f: CollaborationFigures) => ClassSignal> = {
  guardian: (f) => ({
    line: [{ figure: ratio(f.approvals, f.opened) }, ' approvals for every issue or merge request you opened.'],
    tally: [f.approvals, noun('approval'), f.opened, noun('issue or MR opened', 'issues or MRs opened')],
  }),
  mentor: (f) => ({
    line: [
      'You worked with ',
      { figure: f.people },
      ' people across ',
      { figure: f.comments + f.approvals },
      ' comments and approvals.',
    ],
    tally: [
      f.people,
      noun('person', 'people'),
      f.comments + f.approvals,
      noun('comment or approval', 'comments and approvals'),
    ],
  }),
  engine: (f) => ({
    line: [
      'You made ',
      { figure: ratio(f.contributions, f.activeDays) },
      ' contributions for every day you were active.',
    ],
    tally: [f.contributions, noun('contribution'), f.activeDays, noun('active day')],
  }),
  pioneer: (f) => ({
    line: [{ figure: percent(f.opened, events(f)) }, ' of what you did opened something new.'],
    tally: [f.opened, noun('thing opened', 'things opened'), events(f), noun('contribution')],
  }),
  refactorer: (f) => ({
    line: [{ figure: percent(f.closed, events(f)) }, ' of what you did closed something out.'],
    tally: [f.closed, noun('thing closed', 'things closed'), events(f), noun('contribution')],
  }),
  artisan: (f) => ({
    line: [{ figure: percent(f.designs, events(f)) }, ' of what you did was design work.'],
    tally: [f.designs, noun('design change'), events(f), noun('contribution')],
  }),
};

const yourClass = (f: CollaborationFigures, key: ArchetypeKey, tally: ClassTally): Built => {
  const signal = SIGNALS[key](f);
  const [a, aNoun, b, bNoun] =
    tally === 'the class signal'
      ? signal.tally
      : ([f.comments, noun('comment'), f.approvals, noun('approval')] as const);
  const nouns: TallyNouns = [aNoun, bNoun];
  const title = ARCHETYPE_TITLES[key];
  return {
    id: 'your-class',
    name: 'Your class',
    objective: 'Receive your reading',
    code: `CLS/${CLASS_CODES[key]}`,
    archetype: { key, title },
    tallyNouns: nouns,
    copy: {
      arrival: { headline: [], body: [] },
      payoff: {
        headline: ['You’re ', { figure: title.replace(/^The /, 'the '), key: true }],
        body: [signal.line, [WHY[key]], ['The way out is ahead.']],
      },
      counter: { total: 100, unit: 'your card', percent: true },
      tally: [
        [{ figure: a || undefined }, ` ${nounOf(a, aNoun)}`],
        [{ figure: b || undefined }, ` ${nounOf(b, bNoun)}`],
        [{ figure: a > 0 && b > 0 ? (a / b).toFixed(1) : undefined }, ' to 1'],
      ],
    },
  } as Built;
};

const ORDER: readonly LevelId[] = [
  'boot',
  'first-commit',
  'boardwalk',
  'glow-water',
  'duo-bay',
  'first-light',
  'camp',
  'beacons',
  'big-climb',
  'stilt-village',
  'complex',
  'canal',
  'achievements',
  'your-class',
];

export const PLACES = ORDER.filter((id) => id !== 'duo-bay');

export const collaborationLevels = (
  f: CollaborationFigures,
  context: StoryContext,
  choices: RouteChoices,
): StoryLevel[] => {
  const unchanged = storyLevels(f.code, context);
  const kept = (id: LevelId): Built | null => unchanged.find((level) => level.id === id) ?? null;
  const built: Partial<Record<LevelId, Built | null>> = {
    'first-commit': firstStep(f, choices.first),
    boardwalk: boardwalk(f),
    studio: studioLevel(f, choices.studioLeads),
    'glow-water': kept('glow-water'),
    'duo-bay': kept('duo-bay'),
    'first-light': kept('first-light'),
    camp: camp(f, choices.rank),
    beacons: beacons(f, choices.rank),
    'big-climb': bigClimb(f, choices.perMonth),
    'stilt-village': kept('stilt-village'),
    complex: complex(f),
    canal: canal(f, choices.perMonth),
    achievements: kept('achievements'),
    'your-class': yourClass(f, choices.archetype, choices.tally),
  };
  const order = ORDER.flatMap((id) => (id === choices.studioAfter ? [id, 'studio' as const] : [id]));
  const shown = order.filter((id) => id === 'boot' || built[id]);
  const total = shown.length;
  return shown.map((id, index) => {
    const level: Built =
      id === 'boot'
        ? {
            id: 'boot',
            name: 'Boot',
            objective: 'Boot the runner',
            code: 'SYS/BOOT',
            copy: bootCopy(context.reader.username, context.gitlabYear, total),
          }
        : (built[id] as Built);
    return { ...level, copy: levelCopyShown(level.copy), hud: { number: index + 1, total } } as StoryLevel;
  });
};

export const collaborationPlans = (choices: RouteChoices): LevelPlan[] => [
  ...LEVEL_PLANS,
  { id: 'studio', build: studio(choices.studioLeads), route: duoBayRoute },
];
