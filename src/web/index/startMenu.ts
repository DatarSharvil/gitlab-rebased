import { JOURNEY_NAMES, type Journey, type PlayedRoute } from './runPlan';

export type MenuChoice =
  | 'resume'
  | 'play'
  | 'journeys'
  | 'journey'
  | 'levels'
  | 'card'
  | 'bugRun'
  | 'dashboard'
  | 'startBugRun'
  | 'leaderboard';

export interface MenuItem {
  choice: MenuChoice;
  label: string;
  heading?: string;
  submenu?: readonly MenuItem[];
  journey?: Journey;
}

export interface MenuFor {
  visitor: boolean;
  finished: boolean;
  fromLevel?: boolean;
  left?: boolean;
  board?: boolean;
  journeys?: readonly Journey[];
  sample?: boolean;
}

const MOVES: Record<string, (at: number, last: number) => number> = {
  ArrowDown: (at, last) => (at >= last ? 0 : at + 1),
  ArrowUp: (at, last) => (at <= 0 ? last : at - 1),
  Home: () => 0,
  End: (_, last) => last,
};

export const cursorAfter = (key: string, at: number, count: number): number | undefined =>
  Object.hasOwn(MOVES, key) ? MOVES[key]?.(at, count - 1) : undefined;

export const focusAfter = (before: readonly MenuItem[], after: readonly MenuItem[], at: number): number => {
  const kept = after.findIndex(({ choice }) => choice === before[at]?.choice);
  return kept >= 0 ? kept : Math.max(0, Math.min(at, after.length - 1));
};

const DASHBOARD: MenuItem = { choice: 'dashboard', label: 'Dashboard' };

const BUG_RUN_WITH_A_BOARD: readonly MenuItem[] = [
  { choice: 'startBugRun', label: 'Start' },
  { choice: 'leaderboard', label: 'Leaderboard' },
];

const RESUMING: readonly MenuItem[] = [
  { choice: 'resume', label: 'Continue' },
  { choice: 'play', label: 'Restart' },
];

const STARTING: readonly MenuItem[] = [{ choice: 'play', label: 'Start' }];

const ROUTE_OF: Record<Exclude<Journey, 'private'>, PlayedRoute> = {
  code: 'code',
  collaboration: 'collaboration',
  'sample-code': 'code',
  'sample-collaboration': 'collaboration',
};

const journeyNamed = (journey: Journey, visitor: boolean): string =>
  journey === 'private' ? (visitor ? 'Their year' : 'Your year') : JOURNEY_NAMES[ROUTE_OF[journey]];

const otherJourneys = (journeys: readonly Journey[], visitor: boolean): MenuItem[] =>
  journeys.length === 0
    ? []
    : [
        {
          choice: 'journeys',
          label: 'Other journeys',
          heading: journeys.every((journey) => journey === 'code' || journey === 'collaboration')
            ? 'Other journeys'
            : 'Sample years',
          submenu: journeys.map((journey) => ({ choice: 'journey', label: journeyNamed(journey, visitor), journey })),
        },
      ];

export const menuOf = ({
  visitor,
  finished,
  fromLevel = false,
  left = false,
  board = false,
  journeys = [],
  sample = false,
}: MenuFor): MenuItem[] => {
  const lead = [
    ...(fromLevel || (left && !visitor) ? RESUMING : STARTING),
    ...otherJourneys(fromLevel && !sample ? [] : journeys, visitor),
  ];
  return visitor || finished
    ? [
        ...lead,
        { choice: 'levels', label: 'Level select' },
        ...(sample ? [] : [{ choice: 'card', label: visitor ? 'Show the card' : 'Show your card' } as const]),
        { choice: 'bugRun', label: 'Bug run', ...(board && { submenu: BUG_RUN_WITH_A_BOARD }) },
        DASHBOARD,
      ]
    : [...lead, DASHBOARD];
};
