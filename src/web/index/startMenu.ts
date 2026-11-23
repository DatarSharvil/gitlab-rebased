export type MenuChoice = 'play' | 'levels' | 'card' | 'dashboard';

export interface MenuItem {
  choice: MenuChoice;
  label: string;
}

export interface MenuReader {
  visitor: boolean;
  finished: boolean;
}

const MOVES: Record<string, (at: number, last: number) => number> = {
  ArrowDown: (at, last) => (at >= last ? 0 : at + 1),
  ArrowUp: (at, last) => (at <= 0 ? last : at - 1),
  Home: () => 0,
  End: (_, last) => last,
};

export const cursorAfter = (key: string, at: number, count: number): number | undefined =>
  Object.hasOwn(MOVES, key) ? MOVES[key]?.(at, count - 1) : undefined;

const START: MenuItem = { choice: 'play', label: 'Start' };
const DASHBOARD: MenuItem = { choice: 'dashboard', label: 'Dashboard' };

export const menuOf = ({ visitor, finished }: MenuReader): MenuItem[] =>
  visitor || finished
    ? [
        START,
        { choice: 'levels', label: 'Level select' },
        { choice: 'card', label: visitor ? 'Show the card' : 'Show your card' },
        DASHBOARD,
      ]
    : [START, DASHBOARD];
