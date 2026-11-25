// Ported from kit 2026-11-08.
import { formatFigure } from '../components/figureFormat';
import { MONTH_ABBREVIATIONS, MONTHS, peakOf } from '../components/months';
import { contributorLevelRarity, RARITIES, TOP_CONTRIBUTOR_LEVEL } from '../figures/achievements';
import type { DayPart } from '../figures/activity';
import type { Archetype, ArchetypeFigures } from './archetype';
import { builderTypeCopy } from './archetypeCopy';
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
import type { StoryFigures } from './storyFigures';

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

export const bootCopy = (username: string, gitlabYear: string, levels: number, profile?: string): LevelCopy => ({
  arrival: {
    headline: ['Rebased ', { figure: gitlabYear, key: true }],
    body: [
      [...linked(profile, `@${username}`), `, this is your year on GitLab, in ${inWords(levels)} levels.`],
      ['Reach the end to see what kind of builder you are.'],
    ],
  },
  tally: [
    ['mount runner'],
    ['ok'],
    ['link gitlab'],
    ['ok'],
    [`load fy${gitlabYear.slice(-2)}`],
    [`${daysInYear(Number(gitlabYear))} days`],
    ['ok'],
  ],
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
      ['“', { figure: firstMergedTitle ?? undefined }, '”'],
    ],
  };
};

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

type Camp = Pick<StoryFigures, 'projectMerges' | 'totalMergedMRs'>;

export const campCopy = ({ projectMerges, totalMergedMRs: all }: Camp, page?: string): LevelCopy => {
  const top = projectMerges[0] ?? { name: null, merged: 0 };
  const name = top.name ?? 'a private project';
  const changes = plural(all, 'change');
  const everyOne = top.merged >= all;
  return {
    arrival: {
      headline: ['You made camp in ', ...linked(page, { figure: name, key: true })],
      body: [
        all === 1
          ? ['Your only change happened here.']
          : everyOne
            ? ['Every one of your ', { figure: all }, ` ${changes} happened here.`]
            : [{ figure: top.merged }, ' of your ', { figure: all }, ` ${changes} happened here.`],
      ],
    },
    payoff: {
      headline: [{ figure: top.merged, key: true }, ' of ', { figure: all }, ` ${changes} landed here`],
      body: [
        [...linked(page, top.name ?? 'A private project'), ' is where you did most of the year’s work.'],
        ...(everyOne ? [] : [['The rest went to other projects.']]),
      ],
    },
    counter: { total: top.merged, unit: 'lit here' },
  };
};

export const beaconsCopy = (others: StoryFigures['projectMerges'], page?: string): LevelCopy => {
  const count = others.length;
  const first = others[0] ?? { name: null, merged: 0 };
  const burns = counted(first.merged, 'change');
  return {
    arrival: {
      headline: [{ figure: count, key: true }, ` more ${plural(count, 'project')}`],
      body:
        count === 1
          ? [['One other place you worked.'], [...linked(page, first.name ?? 'It'), ` burns with ${burns}.`]]
          : [
              ['A beacon for each of them, numbered with the changes you merged there.'],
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
  monthlyMerges: StoryFigures['monthlyMerges'],
  pipelineMarathon: StoryFigures['pipelineMarathon'],
): LevelCopy => {
  const peak = peakOf(monthlyMerges);
  const merged = peak?.merged ?? 0;
  const changes = plural(merged, 'change');
  return {
    arrival: {
      headline: ['Which month was your big climb?'],
      body: [
        ['Twelve stones, January to December, each as tall as the changes you merged that month.'],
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

const mostDiscussedLine = ({ title, url, comments, others }: NonNullable<StoryFigures['mostDiscussed']>): Phrase[] => [
  ...titled(title, url),
  ' drew ',
  { figure: comments },
  ' comments from you and ',
  { figure: others },
  ' others. Together, you got it merged.',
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

const LINKED = 'All of it linked by what you shipped and reviewed';

const alongTheWay = (issueCount: number, commentCount: number | null): Phrase[] => {
  const along = [
    ...(issueCount > 0 ? [counted(issueCount, 'issue')] : []),
    ...(commentCount ? [counted(commentCount, 'comment')] : []),
  ];
  if (along.length === 0) return [`${LINKED}.`];
  return [
    `${LINKED}: `,
    ...along.flatMap((figure, i): Phrase[] => [...(i ? [', '] : []), { figure }]),
    ' along the way.',
  ];
};

const stillOpenLine = ({ title, url, comments }: NonNullable<StoryFigures['stillOpen']>): Phrase[] => [
  ...(title === null ? ['An issue in a private project'] : titled(title, url)),
  ' is still open, ',
  { figure: comments },
  ' comments in. Some lines are still being drawn.',
];

export const complexCopy = (
  {
    projectMerges,
    uniqueCollaborators,
    issueCount,
    commentCount,
    stillOpen,
  }: Pick<StoryFigures, 'projectMerges' | 'uniqueCollaborators' | 'issueCount' | 'commentCount' | 'stillOpen'>,
  page?: string,
): LevelCopy => {
  const projects = projectMerges.length;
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
      body: [alongTheWay(issueCount, commentCount)],
    },
    payoff:
      others === 0
        ? { headline: [{ figure: 'One', key: true }, ' project, all of it yours.'], body: [litInWindows], ...moment }
        : {
            headline: [{ figure: counted(projects, 'project'), key: true }, ', one network'],
            body: [
              litInWindows,
              ['Every line leads back to ', ...linked(page, projectMerges[0]?.name ?? 'your top project'), '.'],
            ],
            ...moment,
          },
    ...(others > 0 && { counter: { total: others, unit: 'projects linked' } }),
  };
};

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

export const yourClassCopy = (figures: ArchetypeFigures, type: Archetype | null): LevelCopy => {
  const { totalReviewedMRs: reviews, totalMergedMRs: merged } = figures;
  const [line] = builderTypeCopy(figures).body;
  return {
    arrival: { headline: [], body: [] },
    payoff: {
      headline: type
        ? ['You’re ', { figure: type.title.replace(/^The /, 'the '), key: true }]
        : ['You’re a ', { figure: 'builder', key: true }],
      body: [...(line ? [line] : []), ['The way out is ahead.']],
    },
    counter: { total: 100, unit: 'your card', percent: true },
    tally: [
      [{ figure: present(reviews) }, ` ${plural(reviews, 'review')}`],
      [{ figure: present(merged) }, ` ${plural(merged, 'change')}`],
      [{ figure: reviews > 0 && merged > 0 ? (reviews / merged).toFixed(1) : undefined }, ' to 1'],
    ],
  };
};
