export type MenuChoice = 'resume' | 'play' | 'levels' | 'card' | 'bugRun' | 'dashboard' | 'startBugRun' | 'leaderboard';

export interface MenuItem {
  choice: MenuChoice;
  label: string;
  submenu?: readonly MenuItem[];
}

export interface MenuFor {
  visitor: boolean;
  finished: boolean;
  fromLevel?: boolean;
  left?: boolean;
  board?: boolean;
}

const MOVES: Record<string, (at: number, last: number) => number> = {
  ArrowDown: (at, last) => (at >= last ? 0 : at + 1),
  ArrowUp: (at, last) => (at <= 0 ? last : at - 1),
  Home: () => 0,
  End: (_, last) => last,
};

export const cursorAfter = (key: string, at: number, count: number): number | undefined =>
  Object.hasOwn(MOVES, key) ? MOVES[key]?.(at, count - 1) : undefined;

export const LEVEL_ROWS = 7;

const ACROSS: Record<string, (at: number, last: number, rows: number) => number> = {
  ArrowRight: (at, last, rows) => (Math.floor(at / rows) < Math.floor(last / rows) ? Math.min(at + rows, last) : at),
  ArrowLeft: (at, _, rows) => (at >= rows ? at - rows : at),
};

export const acrossAfter = (key: string, at: number, count: number, rows: number): number | undefined =>
  Object.hasOwn(ACROSS, key) ? ACROSS[key]?.(at, count - 1, rows) : undefined;

export const lineUnder = (levels: readonly { about?: string }[], at: number): string =>
  (at > 0 && levels[at - 1]?.about) || '';

export const focusAfter = (before: readonly MenuItem[], after: readonly MenuItem[], at: number): number => {
  const kept = after.findIndex(({ choice }) => choice === before[at]?.choice);
  return kept >= 0 ? kept : Math.max(0, Math.min(at, after.length - 1));
};

const DASHBOARD: MenuItem = { choice: 'dashboard', label: 'Dashboard' };

const BUG_RUN_WITH_A_BOARD: readonly MenuItem[] = [
  { choice: 'startBugRun', label: 'Start' },
  { choice: 'leaderboard', label: 'Leaderboard' },
];

const leadOf = (resumes: boolean): MenuItem[] =>
  resumes
    ? [
        { choice: 'resume', label: 'Continue' },
        { choice: 'play', label: 'Restart' },
      ]
    : [{ choice: 'play', label: 'Start' }];

export const menuOf = ({ visitor, finished, fromLevel = false, left = false, board = false }: MenuFor): MenuItem[] => {
  const lead = leadOf(fromLevel || (left && !visitor));
  return visitor || finished
    ? [
        ...lead,
        { choice: 'levels', label: 'Level select' },
        { choice: 'card', label: visitor ? 'Show the card' : 'Show your card' },
        { choice: 'bugRun', label: 'Bug run', ...(board && { submenu: BUG_RUN_WITH_A_BOARD }) },
        DASHBOARD,
      ]
    : [...lead, DASHBOARD];
};
