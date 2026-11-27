// Ported from kit 2026-11-08.
import type { ContributionAction } from '~/cli/contributions/contribution_bucketing';
import { formatFigure } from '../components/figureFormat';
import { MONTH_ABBREVIATIONS, MONTHS, peakOf } from '../components/months';
import { contributorLevelRarity, RARITIES, TOP_CONTRIBUTOR_LEVEL } from '../figures/achievements';
import type { DayPart } from '../figures/activity';
import type { Archetype, ArchetypeFigures } from './archetype';
import { builderTypeCopy, PRIVATE_YEAR_WHY } from './archetypeCopy';
import { CONTRIBUTOR_PLATFORM } from './game/end/nextContributorLevel';
import { CEILINGS, inTheRow } from './levelObjects';
import {
  counted,
  type Figure,
  inWords,
  type LevelCopyText,
  linked,
  type Phrase,
  plural,
  type ShownPhrase,
} from './phrases';
import type { PrivateYearFacts } from './privateYear';
import type { PlayedRoute } from './runPlan';
import type { FirstContribution, StoryFigures } from './storyFigures';
import type { LevelId } from './storyLevels';

export interface LevelCounter {
  total: number;
  unit: string;
  per?: string;
  percent?: boolean;
}

const running = (text: string): ShownPhrase => ({ text, key: false, dim: false, running: true });

export const counterLine = (counter: LevelCounter | undefined, done: number): ShownPhrase[] => {
  if (!counter) return [];
  if (counter.percent) return [`${counter.unit} · `, running(String(Math.round((done / counter.total) * 100))), '%'];
  return [
    running(formatFigure(done)),
    ` of ${formatFigure(counter.total)} ${counter.unit}${counter.per ? `, ${counter.per}` : ''}`,
  ];
};

export interface LevelCopy {
  arrival: LevelCopyText;
  payoff?: LevelCopyText;
  counter?: LevelCounter;
  tally?: readonly (readonly Phrase[])[];
}

const DAY_MS = 86_400_000;

const daysInYear = (year: number) => (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / DAY_MS;

const present = (count: number): Figure => (count > 0 ? count : undefined);

export interface Noun {
  one: string;
  many: string;
}

export type TallyNouns = readonly [Noun, Noun];

export const nounOf = (count: number, { one, many }: Noun): string => (Math.abs(count) === 1 ? one : many);

const countOf = (count: number, noun: Noun): string => `${formatFigure(count)} ${nounOf(count, noun)}`;

export interface Measure extends Noun {
  made: string;
}

export const CHANGES: Measure = { one: 'change', many: 'changes', made: 'you merged' };

export const CONTRIBUTIONS: Measure = { one: 'contribution', many: 'contributions', made: 'you made' };

export type BootClose = 'builder' | 'collaborator' | 'class';

const BOOT_CLOSE: Record<BootClose, string> = {
  builder: 'Reach the end to see what kind of builder you are.',
  collaborator: 'Reach the end to see what kind of collaborator you are.',
  class: 'Reach the end to see your class.',
};

const bootTally = (gitlabYear: string): NonNullable<LevelCopy['tally']> => [
  ['mount runner'],
  ['ok'],
  ['link gitlab'],
  ['ok'],
  [`load fy${gitlabYear.slice(-2)}`],
  [`${daysInYear(Number(gitlabYear))} days`],
  ['ok'],
];

export const bootCopy = (
  username: string,
  gitlabYear: string,
  levels: number,
  close: BootClose,
  profile?: string,
): LevelCopy => ({
  arrival: {
    headline: ['Rebased ', { figure: gitlabYear, key: true }],
    body: [
      [...linked(profile, `@${username}`), `, this is your year on GitLab, in ${inWords(levels)} levels.`],
      [BOOT_CLOSE[close]],
    ],
  },
  tally: bootTally(gitlabYear),
});

export const sampleBootCopy = (gitlabYear: string, levels: number, route: PlayedRoute): LevelCopy => ({
  arrival: {
    headline: ['A ', { figure: 'sample', key: true }, ` ${route} year`],
    body: [
      [`An invented year, to show what a ${route} year plays like, in ${inWords(levels)} levels.`],
      ['Reach the end to see its card. Your own card stays yours.'],
    ],
  },
  tally: bootTally(gitlabYear),
});

export const dayOfYear = (isoDate: string): number => {
  const year = Number(isoDate.slice(0, 4));
  return Math.round((Date.parse(`${isoDate}T00:00:00Z`) - Date.UTC(year, 0, 1)) / DAY_MS) + 1;
};

export const firstCommitCopy = (
  firstMergedOn: string,
  firstMergedTitle: StoryFigures['firstMergedTitle'],
  firstMergedUrl?: string,
): LevelCopy => {
  const [, month, day] = firstMergedOn.split('-').map(Number);
  return {
    arrival: {
      headline: ['Your journey began on ', { figure: `${MONTH_ABBREVIATIONS[(month ?? 1) - 1]} ${day}` }],
      body: [
        firstMergedTitle
          ? ['Your first step was ', ...linked(firstMergedUrl, { figure: `“${firstMergedTitle}”` }), '.']
          : ['Your first step was one merge request, in a private project.'],
        ['Everything after traces back to it.'],
      ],
    },
    tally: [
      ['Merge request'],
      ['day ', { figure: dayOfYear(firstMergedOn) }, ` of ${daysInYear(Number(firstMergedOn.slice(0, 4)))}`],
    ],
  };
};

export const dayOneCopy = ({ joined, yearOnGitLab, award }: PrivateYearFacts, gitlabYear: string): LevelCopy => ({
  arrival: {
    headline: ['You joined GitLab on ', { figure: joined.on, key: true }],
    body: [
      [`${gitlabYear} is your `, { figure: `${yearOnGitLab.ordinal} year` }, ' here.'],
      ...(award ? [['This year you were awarded ', { figure: award }, '.']] : []),
    ],
  },
  tally: [['joined'], [{ figure: joined.on }], ['year ', { figure: yearOnGitLab.word }]],
});

const titled = (title: string, url: string | null): Phrase[] => linked(url ?? undefined, { figure: `“${title}”` });

const longestRoadLine = ({ title, url, days }: NonNullable<StoryFigures['longestRoad']>): Phrase[] =>
  title === null
    ? ['The longest plank took ', { figure: days }, ' days to lay, in a private project.']
    : ['The longest plank, ', ...titled(title, url), ', took ', { figure: days }, ' days to lay.'];

export const boardwalkCopy = (merged: number, longestRoad: StoryFigures['longestRoad']): LevelCopy => ({
  arrival: {
    headline: ['You shipped ', { figure: merged }, ` ${plural(merged, 'change')}`],
    body:
      merged === 1
        ? [['It went through review and landed.'], ['One plank, and the way across.']]
        : [['Each one went through review and landed.'], ['One plank each, all the way across.']],
  },
  payoff: {
    headline: ['You shipped ', { figure: merged, key: true }, ` ${plural(merged, 'change')}`],
    body: [[merged === 1 ? 'It merged.' : 'Every one of them merged.'], ['Behind you, the way is lit.']],
    ...(longestRoad && { moment: longestRoadLine(longestRoad) }),
  },
  counter: { total: merged, unit: 'planks laid' },
});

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

export const firstContributionCopy = ({ on, action, project }: FirstContribution, page?: string): LevelCopy => {
  const [, month, day] = on.split('-').map(Number);
  const step = FIRST_STEPS[action];
  return {
    arrival: {
      headline: ['Your year began on ', { figure: `${MONTH_ABBREVIATIONS[(month ?? 1) - 1]} ${day}` }],
      body: [
        project
          ? ['Your first step was ', { figure: step.a }, ' in ', ...linked(page, { figure: project }), '.']
          : ['Your first step was ', { figure: step.a }, ', in a private project.'],
        ['Everything after traces back to it.'],
      ],
    },
    tally: [
      [step.tally],
      ['day ', { figure: dayOfYear(on) }, ` of ${daysInYear(Number(on.slice(0, 4)))}`],
      [{ figure: project ?? undefined }],
    ],
  };
};

export const commentsCopy = (comments: number): LevelCopy => ({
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
});

const STAMPS = 'A stamp on the sheet for every approval you gave.';

const EASELS = 'An easel for every design you put up.';

export const studioCopy = (approvals: number, designs: number): LevelCopy => {
  const approved = { figure: counted(approvals, 'approval') };
  const designed = { figure: counted(designs, 'design') };
  if (designs === 0)
    return {
      arrival: { headline: [{ ...approved, key: true }], body: [[STAMPS]] },
      payoff: {
        headline: [{ figure: approvals, key: true }, ` ${plural(approvals, 'sign-off')}`],
        body: [[approvals === 1 ? 'It carries your yes.' : 'Every one of them carries your yes.']],
      },
      counter: { total: approvals, unit: 'stamped' },
    };
  return {
    arrival: {
      headline: [{ ...designed, key: true }, ...(approvals > 0 ? [', ', approved] : [])],
      body: [[EASELS], ...(approvals > 0 ? [[STAMPS]] : [])],
    },
    payoff: {
      headline: [{ figure: designs, key: true }, ` ${plural(designs, 'design')}, all hung`],
      body: [
        [designs === 1 ? 'Out where people could see it.' : 'Every one of them out where people could see it.'],
        ...(approvals > 0 ? [[approved, ' stamped beside them.']] : []),
      ],
    },
    counter: { total: designs, unit: 'hung' },
  };
};

export const STREAK_NAMED = 3;

const article = (count: number): string => (/^(8|11$|18$)/.test(String(count)) ? 'an' : 'a');

type Glow = Pick<StoryFigures, 'contributions' | 'activeDays' | 'longestStreak'>;

export const glowWaterCopy = ({ contributions, activeDays, longestStreak }: Glow, per = 1): LevelCopy => {
  const streak = longestStreak && longestStreak.days >= STREAK_NAMED ? longestStreak : undefined;
  const streakMonth = streak && MONTHS[Number(streak.from.slice(5, 7)) - 1];
  const days = counted(activeDays, 'day');
  const each = per > 1 ? `${inWords(per)} per light` : 'one light each';
  const coral: Phrase[] =
    per > 1
      ? [
          'The coral lights are your ',
          { figure: `${streak?.days}-day` },
          ` ${streakMonth} streak, lit every day in a row.`,
        ]
      : ['The ', { figure: streak?.days }, ` coral ones are your ${streakMonth} streak, lit every day in a row.`];
  return {
    arrival: {
      headline: ['You made ', { figure: contributions, key: true }, ` ${plural(contributions, 'contribution')}`],
      body: [
        streak
          ? [
              `${days}, ${each}, with ${article(streak.days)} `,
              { figure: `${streak.days}-day` },
              ` streak in ${streakMonth}.`,
            ]
          : [`${days}, ${each}.`],
      ],
    },
    payoff: {
      headline: [{ figure: activeDays, key: true }, ` ${plural(activeDays, 'day')}, ${each}`],
      body: [[{ figure: contributions }, ` ${plural(contributions, 'contribution')}.`], ...(streak ? [coral] : [])],
    },
    counter: { total: activeDays, unit: 'days lit' },
  };
};

export const duoBayCopy = (reviewed: number): LevelCopy => ({
  arrival: {
    headline: [{ figure: reviewed, key: true }, ` ${plural(reviewed, 'change')} reviewed with Duo`],
    body: [[reviewed === 1 ? 'Duo read it first.' : 'Duo read them first.'], ['You still had the final say.']],
  },
  payoff: {
    headline: [{ figure: reviewed, key: true }, ` ${plural(reviewed, 'time')} Duo read first`],
    body: [
      [reviewed === 1 ? 'It came back to you for the call.' : 'Every one came back to you for the call.'],
      ['Reviewed by machine.'],
      ['Cleared by you.'],
    ],
  },
  counter: { total: reviewed, unit: 'reviewed with Duo' },
});

interface Hours {
  peak: Phrase[];
  rhythm: string;
}

const HOURS: Record<DayPart, Hours> = {
  night: {
    peak: ['Your energy peaks at ', { figure: 'night', key: true }],
    rhythm: 'You do your best work while the world sleeps.',
  },
  morning: {
    peak: ['Your energy peaks in the ', { figure: 'morning', key: true }],
    rhythm: 'A fresh start is when you make the most progress.',
  },
  afternoon: {
    peak: ['Your energy peaks in the ', { figure: 'afternoon', key: true }],
    rhythm: 'Once the day is in full swing, so are you.',
  },
  evening: {
    peak: ['Your energy peaks in the ', { figure: 'evening', key: true }],
    rhythm: 'Your ideas flow best once the day settles.',
  },
};

export const BUSIEST_SPAN = 3;

export const busiestSpanOf = (hourly: readonly number[]): { from: number; to: number } | undefined => {
  let best: { from: number; total: number } | undefined;
  for (let from = 0; from + BUSIEST_SPAN <= 24; from++) {
    const total = hourly.slice(from, from + BUSIEST_SPAN).reduce((sum, count) => sum + count, 0);
    if (total > (best?.total ?? 0)) best = { from, total };
  }
  return best && { from: best.from, to: best.from + BUSIEST_SPAN };
};

const clock = (hour: number) => String(hour).padStart(2, '0');

const spanOf = ({ from, to }: { from: number; to: number }) => `${clock(from)} to ${clock(to)}`;

export const firstLightVisitorArrival = (span: { from: number; to: number }): LevelCopy['arrival'] => ({
  headline: ['Busiest ', { figure: spanOf(span), key: true }],
  body: [['On your clock, the stones light up for the hours this year was busiest.']],
});

export const firstLightCopy = (part: DayPart, span: { from: number; to: number }, share: number): LevelCopy => {
  const { peak, rhythm } = HOURS[part];
  const hours = spanOf(span);
  return {
    arrival: { headline: peak, body: [[rhythm], ['The stones light up for the hours you were busiest.']] },
    payoff: {
      headline: ['Most active ', { figure: hours, key: true }],
      body: [[{ figure: `${share}%` }, ' of your year happened in these three hours.']],
    },
    counter: { total: 24, unit: 'hours read' },
    tally: [[{ figure: hours }, ' lit'], ['your time']],
  };
};

export interface ProjectCount {
  name: string | null;
  count: number;
}

export const campCopy = (top: ProjectCount, all: number, measure: Measure, page?: string): LevelCopy => {
  const name = top.name ?? 'a private project';
  const each = nounOf(all, measure);
  const everyOne = top.count >= all;
  return {
    arrival: {
      headline: ['You made camp in ', ...linked(page, { figure: name, key: true })],
      body: [
        all === 1
          ? [`Your only ${measure.one} happened here.`]
          : everyOne
            ? ['Every one of your ', { figure: all }, ` ${each} happened here.`]
            : [{ figure: top.count }, ' of your ', { figure: all }, ` ${each} happened here.`],
      ],
    },
    payoff: {
      headline: [{ figure: top.count, key: true }, ' of ', { figure: all }, ` ${each} landed here`],
      body: [
        [...linked(page, top.name ?? 'A private project'), ' is where you did most of the year’s work.'],
        ...(everyOne ? [] : [['The rest went to other projects.']]),
      ],
    },
    counter: { total: top.count, unit: 'lit here' },
  };
};

export const beaconsCopy = (others: readonly ProjectCount[], measure: Measure, page?: string): LevelCopy => {
  const count = others.length;
  const first = others[0] ?? { name: null, count: 0 };
  const burns = countOf(first.count, measure);
  return {
    arrival: {
      headline: [{ figure: count, key: true }, ` more ${plural(count, 'project')}`],
      body:
        count === 1
          ? [['One other place you worked.'], [...linked(page, first.name ?? 'It'), ` burns with ${burns}.`]]
          : [
              [`A beacon for each of them, numbered with the ${measure.many} ${measure.made} there.`],
              [...linked(page, first.name ?? 'The first'), ` burns brightest, with ${burns}.`],
            ],
    },
    payoff: {
      headline: [{ figure: counted(count, 'beacon'), key: true }, count === 1 ? ', lit' : ', all lit'],
      body: [
        [
          count === 1
            ? 'The one other project you walked into this year, burning as tall as the work you left in it.'
            : 'Every project you walked into this year, burning as tall as the work you left in it.',
        ],
      ],
    },
    counter: { total: count, unit: 'beacons lit' },
  };
};

const marathonLine = ({
  title,
  url,
  pipelines,
  failedJobs,
}: NonNullable<StoryFigures['pipelineMarathon']>): Phrase[] => {
  const ran: Phrase[] = [
    ' ran ',
    { figure: pipelines },
    ` ${plural(pipelines, 'pipeline')}`,
    ...(failedJobs > 0 ? [' and ', { figure: failedJobs }, ` failed ${plural(failedJobs, 'job')}`] : []),
  ];
  return title === null
    ? ['Your steepest pitch', ...ran, ' in a private project, then it merged.']
    : ['Your steepest pitch: ', ...titled(title, url), ...ran, ', then it merged.'];
};

export const bigClimbCopy = (
  monthly: readonly number[],
  measure: Measure = CHANGES,
  pipelineMarathon: StoryFigures['pipelineMarathon'] = null,
): LevelCopy => {
  const peak = peakOf(monthly);
  const merged = peak?.merged ?? 0;
  const changes = nounOf(merged, measure);
  return {
    arrival: {
      headline: ['Which month was your big climb?'],
      body: [
        [`Twelve stones, January to December, each as tall as the ${measure.many} ${measure.made} that month.`],
        ['The tallest is your big climb.'],
      ],
    },
    payoff: {
      headline: ['Then came ', { figure: peak ? MONTHS[peak.month] : undefined, key: true }, ', your big climb'],
      body: [
        peak?.pace != null && peak.pace > 1
          ? [{ figure: merged }, ` ${changes}, `, { figure: `${peak.pace}×` }, ' your usual pace.']
          : [{ figure: merged }, ` ${changes}, your busiest month.`],
        ['Every other month fits in its shadow.'],
      ],
      ...(pipelineMarathon && { moment: marathonLine(pipelineMarathon) }),
    },
    counter: { total: 12, unit: 'months read' },
  };
};

export const totalExchanges = (topCollaborators: StoryFigures['topCollaborators']): number =>
  topCollaborators.reduce((sum, { exchanges }) => sum + exchanges, 0);

const mostDiscussedLine = ({ title, url, comments }: NonNullable<StoryFigures['mostDiscussed']>): Phrase[] => [
  'Your most-discussed change, ',
  ...titled(title, url),
  ', drew ',
  { figure: comments },
  ' comments.',
];

export const stiltVillageCopy = (
  {
    uniqueCollaborators: people,
    topCollaborators,
    mostDiscussed,
  }: Pick<StoryFigures, 'uniqueCollaborators' | 'topCollaborators' | 'mostDiscussed'>,
  profile?: string,
): LevelCopy => {
  const exchanges = totalExchanges(topCollaborators);
  const closest = topCollaborators[0];
  const brightest = closest && `@${closest.username}`;
  return {
    arrival: {
      headline: ['You worked with ', { figure: counted(people, 'teammate'), key: true }],
      body: [
        [{ figure: present(exchanges) }, ` ${plural(exchanges, 'exchange')}, each one a light in a window.`],
        [...linked(profile, { figure: brightest }), ' got ', { figure: closest?.exchanges }, ' of them.'],
      ],
    },
    payoff: {
      headline: [{ figure: exchanges, key: true }, ` ${plural(exchanges, 'exchange')}, every window lit`],
      body: [['The brightest house is ', ...linked(profile, { figure: brightest }), '’s.']],
      ...(mostDiscussed && { moment: mostDiscussedLine(mostDiscussed) }),
    },
    counter: { total: exchanges, unit: 'exchanges lit' },
  };
};

const alongTheWay = (linked: string, along: readonly string[]): Phrase[] => {
  if (along.length === 0) return [`${linked}.`];
  return [
    `${linked}: `,
    ...along.flatMap((figure, i): Phrase[] => [...(i ? [', '] : []), { figure }]),
    ' along the way.',
  ];
};

const someOf = (count: number | null, noun: string): string[] => (count ? [counted(count, noun)] : []);

const stillOpenLine = ({ title, url, comments }: NonNullable<StoryFigures['stillOpen']>): Phrase[] => [
  ...(title === null ? ['An issue in a private project'] : titled(title, url)),
  ' is still open, ',
  { figure: comments },
  ' comments in. Some lines are still being drawn.',
];

const networkCopy = (
  projects: number,
  top: string | null,
  uniqueCollaborators: number,
  along: Phrase[],
  stillOpen: StoryFigures['stillOpen'],
  page?: string,
): LevelCopy => {
  const others = projects - 1;
  const named =
    uniqueCollaborators > 0
      ? `${formatFigure(uniqueCollaborators)} ${uniqueCollaborators === 1 ? 'person' : 'people'}`
      : undefined;
  const litInWindows: Phrase[] = [{ figure: named }, ' lit in the windows.'];
  const moment = stillOpen ? { moment: stillOpenLine(stillOpen) } : {};
  return {
    arrival: {
      headline: [
        { figure: counted(projects, 'project'), key: true },
        ...(named ? ['. ', { figure: named, key: true }] : []),
        '.',
      ],
      body: [along],
    },
    payoff:
      others === 0
        ? { headline: [{ figure: 'One', key: true }, ' project, all of it yours.'], body: [litInWindows], ...moment }
        : {
            headline: [{ figure: counted(projects, 'project'), key: true }, ', one network'],
            body: [litInWindows, ['Every line leads back to ', ...linked(page, top ?? 'your top project'), '.']],
            ...moment,
          },
    ...(others > 0 && { counter: { total: others, unit: 'projects linked' } }),
  };
};

export const complexCopy = (
  {
    projectMerges,
    uniqueCollaborators,
    issueCount,
    commentCount,
    stillOpen,
  }: Pick<StoryFigures, 'projectMerges' | 'uniqueCollaborators' | 'issueCount' | 'commentCount' | 'stillOpen'>,
  page?: string,
): LevelCopy =>
  networkCopy(
    projectMerges.length,
    projectMerges[0]?.name ?? null,
    uniqueCollaborators,
    alongTheWay('All of it linked by what you shipped and reviewed', [
      ...someOf(issueCount, 'issue'),
      ...someOf(commentCount, 'comment'),
    ]),
    stillOpen,
    page,
  );

export const collaborationComplexCopy = (
  projects: number,
  top: string | null,
  {
    uniqueCollaborators,
    contributionsBy,
    stillOpen,
  }: Pick<StoryFigures, 'uniqueCollaborators' | 'contributionsBy' | 'stillOpen'>,
  page?: string,
): LevelCopy =>
  networkCopy(
    projects,
    top,
    uniqueCollaborators,
    alongTheWay('All of it linked by the conversations you were in', [
      ...someOf(contributionsBy.issueOpened ?? 0, 'issue'),
      ...someOf(contributionsBy.approved ?? 0, 'approval'),
    ]),
    stillOpen,
    page,
  );

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const achievementsCopy = (
  {
    achievements,
    privateAwards,
    contributorLevelAwarded: tier,
    contributorLevelMonth: month,
    contributorJourneyTag: tag,
    contributorLevelHeld: held,
    contributorLevelHeldSince: since,
  }: Pick<
    StoryFigures,
    | 'achievements'
    | 'privateAwards'
    | 'contributorLevelAwarded'
    | 'contributorLevelMonth'
    | 'contributorJourneyTag'
    | 'contributorLevelHeld'
    | 'contributorLevelHeldSince'
  >,
  most: number = CEILINGS.frame,
): LevelCopy => {
  const row = inTheRow(achievements);
  const count = row.length;
  const awards = row.reduce((sum, { count: times }) => sum + times, 0);
  const named = counted(count, 'achievement');
  const ranked = [
    ...row,
    ...(tier === null ? [] : [{ name: `Level ${tier} Contributor`, rarity: contributorLevelRarity(tier) }]),
  ];
  const rarest = ranked.reduce<{ name: string; rarity: number } | null>(
    (top, { name, rarity }) => (rarity !== null && rarity > (top?.rarity ?? -1) ? { name, rarity } : top),
    null,
  );
  const headline: Phrase[] =
    tier !== null
      ? linked(CONTRIBUTOR_PLATFORM, 'Level ', { figure: tier, key: true }, ' Contributor')
      : tag
        ? linked(CONTRIBUTOR_PLATFORM, { figure: tag, key: true })
        : [{ figure: named, key: true }, ' awarded'];
  const reached: Phrase[][] = tier !== null && month !== null ? [[`Reached in ${MONTHS[month]}.`]] : [];
  const shown = Math.min(count, most);
  const kept: Phrase[][] =
    count === 0
      ? []
      : awards > count
        ? [[{ figure: awards }, ' awards across ', { figure: named }, '.']]
        : [[{ figure: named }, ' awarded this year.']];
  const elsewhere: Phrase[][] =
    count > shown
      ? [['The top ', { figure: shown }, ' are here, the other ', { figure: count - shown }, ' on your dashboard.']]
      : [];
  const carried = tier === null ? held : null;
  const glow: Phrase[][] = rarest || carried !== null ? [['The rarer the award, the brighter the glow.']] : [];
  const standing: Phrase[][] =
    carried !== null && since !== null ? [[`Level ${carried} Contributor, held since ${since}.`]] : [];
  const compared = row.some(({ rarity }) => rarity !== null);
  const rarity: Phrase[][] = rarest && compared ? [[`Rarest: ${rarest.name}, ${RARITIES[rarest.rarity]}.`]] : [];
  const notPublic: Phrase[] = [{ figure: present(privateAwards) }, ' more from groups that aren’t public.'];
  const cells: Phrase[][] =
    tier === null
      ? []
      : [
          [
            tier >= TOP_CONTRIBUTOR_LEVEL
              ? `All ${inWords(TOP_CONTRIBUTOR_LEVEL)} rings lit.`
              : `${capitalised(inWords(tier))} of ${inWords(TOP_CONTRIBUTOR_LEVEL)} rings lit.`,
          ],
        ];
  return {
    arrival: { headline, body: [...reached, ...kept, ...elsewhere, ...standing, ...glow] },
    payoff: { headline, body: [...reached, ...kept, ...elsewhere, ...rarity, ...standing, notPublic, ...cells] },
    ...(shown > 0 && { counter: { total: shown, unit: shown === 1 ? 'achievement awarded' : 'achievements awarded' } }),
  };
};

export const mergeSpan = (hours: number | null): string | undefined => {
  if (hours === null) return undefined;
  const minutes = Math.round(hours * 60);
  if (minutes < 60) return counted(Math.max(1, minutes), 'minute');
  if (hours < 48) return counted(Math.round(hours), 'hour');
  return counted(Math.round(hours / 24), 'day');
};

export const canalCopy = ({
  medianMergeHours,
  totalMergedMRs,
}: Pick<StoryFigures, 'medianMergeHours' | 'totalMergedMRs'>): LevelCopy => {
  const span = mergeSpan(medianMergeHours);
  const one = totalMergedMRs === 1;
  const changes = plural(totalMergedMRs, 'change');
  const pipes: Phrase[] = one
    ? ['One pipe pours it into the canal.']
    : ['Each pipe holds some of your ', { figure: present(totalMergedMRs) }, ' changes.'];
  const timed: Phrase[] = one
    ? ['From opening the merge request to merging it.']
    : ['That’s how long a typical merge request of yours stays open.'];
  return {
    arrival: {
      headline: span
        ? [one ? 'Your change merged in ' : 'You merge a change in about ', { figure: span, key: true }]
        : [one ? 'Your change flows to ' : 'Your changes flow to ', { figure: 'main', key: true }],
      body: [...(span ? [timed] : []), pipes],
    },
    payoff: {
      headline: ['Everything flows to ', { figure: 'main', key: true }],
      body: [
        one ? ['Your change is on main.'] : ['All ', { figure: present(totalMergedMRs) }, ' changes are on main.'],
        one
          ? ['It got there ', { figure: span }, ' after you opened it.']
          : ['Half of them took under ', { figure: span }, '.'],
      ],
    },
    counter: { total: totalMergedMRs, unit: `${changes} merged` },
    tally: [
      [{ figure: totalMergedMRs }, ` ${changes}`],
      [{ figure: span }, ' to main'],
    ],
  };
};

export const flowCopy = (monthly: readonly number[]): LevelCopy => {
  const total = monthly.reduce((sum, count) => sum + count, 0);
  const months = monthly.filter((count) => count > 0).length;
  const perMonth = Math.max(1, Math.round(total / Math.max(1, months)));
  const peak = peakOf(monthly);
  const one = total === 1;
  return {
    arrival: {
      headline:
        months === 12
          ? ['Your work flowed ', { figure: 'every month', key: true }]
          : ['Your work flowed in ', { figure: `${months} of 12`, key: true }, ' months'],
      body: [
        one
          ? ['One pipe pours it into the canal.']
          : ['Each pipe holds some of your ', { figure: total }, ' contributions.'],
      ],
    },
    payoff: {
      headline: [{ figure: total, key: true }, ` ${plural(total, 'contribution')}, one canal`],
      body: [
        one
          ? ['It got there in ', { figure: peak ? MONTHS[peak.month] : undefined }, '.']
          : ['About ', { figure: perMonth }, ' a month, all flowing the same way.'],
        ...(one ? [] : [[{ figure: peak ? MONTHS[peak.month] : undefined }, ' ran deepest.']]),
      ],
    },
    counter: { total, unit: `${plural(total, 'contribution')} poured in` },
    tally: [
      [{ figure: total }, ` ${plural(total, 'contribution')}`],
      [{ figure: perMonth }, ' a month'],
    ],
  };
};

type UncountedPlace = Exclude<LevelId, 'boot' | 'your-class'>;

const placed = (arrival: string, about: string, payoff: string, after: string): LevelCopy => ({
  arrival: { headline: [arrival], body: [[about]] },
  payoff: { headline: [payoff], body: [[after]] },
});

const UNCOUNTED: Record<UncountedPlace, LevelCopy> = {
  'first-commit': {
    arrival: { headline: ['Your year began here'], body: [['Every road through it starts with a first step.']] },
  },
  boardwalk: placed(
    'A boardwalk across the water',
    'Walk it end to end.',
    'Across the water',
    'Behind you, the way is lit.',
  ),
  'glow-water': placed(
    'The glow water',
    'It lights for the days you work in the open.',
    'The water glows',
    'Every light here keeps a day for you.',
  ),
  'first-light': placed(
    'The clock at first light',
    'Its stones light for the hours you work in the open.',
    'First light',
    'The day is yours to fill.',
  ),
  'duo-bay': placed(
    'Duo works the bay',
    'Duo can read your work first. You still have the final say.',
    'Duo stands ready',
    'Ask for its review, and it reads first.',
  ),
  'stilt-village': placed(
    'A village on stilts',
    'Its windows light for the people you work with in the open.',
    'The village by the water',
    'Every house here stands ready for a teammate.',
  ),
  camp: placed('You made camp', 'Light the fire and rest a while.', 'Camp is made', 'The fire is yours.'),
  beacons: placed(
    'Beacons on the ridge',
    'They light for each project you work on beyond your camp.',
    'The ridge',
    'Every beacon here stands ready for the next project.',
  ),
  'big-climb': placed(
    'The big climb',
    'Twelve stones, one for each month of the year.',
    'The top of the climb',
    'You climbed it all the same.',
  ),
  complex: placed(
    'The complex',
    'Its lines link the projects and people you work with in the open.',
    'One network',
    'Every line here waits to be drawn.',
  ),
  canal: placed(
    'The canal',
    'Its pipes fill with the work you do in the open.',
    'Every pipe open',
    'The water runs the same way.',
  ),
  achievements: placed(
    'The workshop',
    'Its reactors light for the awards you earn.',
    'The workshop is ready',
    'The reactors stand ready for the next award.',
  ),
  studio: placed('The studio', 'Its easels hang the designs you put up.', 'The studio', 'Every easel stands ready.'),
};

export const uncountedCopy = (place: UncountedPlace): LevelCopy => UNCOUNTED[place];

export const privateClassCopy = (type: Archetype): LevelCopy => ({
  arrival: { headline: [], body: [] },
  payoff: {
    headline: ['You’re ', { figure: type.title.replace(/^The /, 'the '), key: true }],
    body: [[PRIVATE_YEAR_WHY], ['The way out is ahead.']],
  },
  tally: [['your card'], ['ready']],
});

export interface Tallied {
  count: number;
  noun: Noun;
}

const unlessZero = (text: string | undefined): Figure => (text && Number.parseFloat(text) !== 0 ? text : undefined);

const ratioOf = ({ count: over }: Tallied, { count: under }: Tallied, share: boolean): Phrase[] => {
  const ratio = over > 0 && under > 0 ? over / under : undefined;
  return share
    ? [{ figure: unlessZero(ratio === undefined ? undefined : String(Math.round(ratio * 100))) }, '%']
    : [{ figure: unlessZero(ratio?.toFixed(1)) }, ' to 1'];
};

export const yourClassCopy = (
  figures: ArchetypeFigures,
  type: Archetype,
  [over, under]: readonly [Tallied, Tallied],
  share = false,
): LevelCopy => {
  const [line] = builderTypeCopy(figures, type).body;
  return {
    arrival: { headline: [], body: [] },
    payoff: {
      headline: ['You’re ', { figure: type.title.replace(/^The /, 'the '), key: true }],
      body: [...(line ? [line] : []), ['The way out is ahead.']],
    },
    counter: { total: 100, unit: 'your card', percent: true },
    tally: [
      [{ figure: present(over.count) }, ` ${nounOf(over.count, over.noun)}`],
      [{ figure: present(under.count) }, ` ${nounOf(under.count, under.noun)}`],
      ratioOf(over, under, share),
    ],
  };
};
